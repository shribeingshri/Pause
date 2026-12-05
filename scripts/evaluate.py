"""Evaluate PAUSE Rules-only, ML-only, and Hybrid system on held-out and handwritten data.

Outputs:
- artifacts/eval_report.json
- docs/EVAL.md
"""

from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.analyzer import analyze_message
from app.ml import ModelRegistry
from app.rules import analyze_rules
from app.schemas import AnalyzeRequest

DATA_DIR = ROOT / "data"
ARTIFACTS_DIR = ROOT / "artifacts"
DOCS_DIR = ROOT / "docs"


def compute_system_metrics(
    records: list[dict[str, Any]],
    pred_labels: list[str],
) -> dict[str, Any]:
    """Compute confusion matrix and metrics while treating `not_sure` separately.

    Positive class (flagged): `likely_scam` or `be_careful`.
    Negative class (cleared): `looks_ok`.
    Uncertain (`not_sure`): counted separately and excluded from forced binary FP/FN,
    while also reporting overall coverage and end-to-end scam catch rate.
    """
    tp = fp = tn = fn = not_sure_scam = not_sure_legit = 0
    missed_scams: list[dict[str, Any]] = []
    false_alarms: list[dict[str, Any]] = []
    by_cat: dict[str, dict[str, int]] = {}

    for rec, pred in zip(records, pred_labels):
        y_true = int(rec["label"])
        cat = str(rec.get("category", "unknown"))
        bucket = by_cat.setdefault(cat, {"total": 0, "flagged": 0, "cleared": 0, "not_sure": 0})
        bucket["total"] += 1

        if pred == "not_sure":
            bucket["not_sure"] += 1
            if y_true == 1:
                not_sure_scam += 1
            else:
                not_sure_legit += 1
            continue

        is_flagged = pred in {"likely_scam", "be_careful"}
        if is_flagged:
            bucket["flagged"] += 1
        else:
            bucket["cleared"] += 1

        if y_true == 1 and is_flagged:
            tp += 1
        elif y_true == 0 and is_flagged:
            fp += 1
            false_alarms.append({"id": rec.get("id", ""), "category": cat, "pred": pred, "text": rec["text"][:140]})
        elif y_true == 0 and not is_flagged:
            tn += 1
        elif y_true == 1 and not is_flagged:
            fn += 1
            missed_scams.append({"id": rec.get("id", ""), "category": cat, "pred": pred, "text": rec["text"][:140]})

    decided_pos = tp + fn
    decided_neg = tn + fp
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / decided_pos if decided_pos > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    fpr = fp / decided_neg if decided_neg > 0 else 0.0
    total_decided = tp + fp + tn + fn
    accuracy = (tp + tn) / total_decided if total_decided > 0 else 0.0

    return {
        "total_cases": len(records),
        "decided_cases": total_decided,
        "not_sure_count": not_sure_scam + not_sure_legit,
        "not_sure_breakdown": {"actual_scam": not_sure_scam, "actual_legit": not_sure_legit},
        "accuracy_on_decided": round(accuracy, 4),
        "precision": round(precision, 4),
        "scam_recall_on_decided": round(recall, 4),
        "f1_on_decided": round(f1, 4),
        "legit_fpr_on_decided": round(fpr, 4),
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
        "per_category": by_cat,
        "missed_scams": missed_scams[:15],
        "false_alarms": false_alarms[:15],
    }


def eval_handwritten(registry: ModelRegistry) -> dict[str, Any]:
    df = pd.read_csv(DATA_DIR / "handwritten_cases.csv")
    records = []
    rules_preds, ml_preds, hybrid_preds = [], [], []

    for row in df.to_dict(orient="records"):
        rec = {
            "id": row["case_id"],
            "text": str(row["text"]),
            "label": int(row["label"]),
            "category": str(row["category"]),
            "channel": str(row["channel"]),
        }
        records.append(rec)

        r = analyze_rules(rec["text"], channel=rec["channel"])
        if r.legit_warning_detected or len(r.tactics) == 0:
            rules_preds.append("looks_ok")
        elif r.has_high_severity or r.rule_score >= 0.45:
            rules_preds.append("likely_scam")
        else:
            rules_preds.append("be_careful")

        m = registry.predict(rec["text"], channel=rec["channel"])
        if m.predicted_class == "unavailable":
            ml_preds.append("not_sure")
        elif m.predicted_class == "scam":
            ml_preds.append("likely_scam" if m.score >= 0.70 else "be_careful")
        else:
            ml_preds.append("looks_ok")

        h = analyze_message(
            AnalyzeRequest(text=rec["text"], channel=rec["channel"]),
            registry=registry,
            use_llm=False,
            use_urlhaus=False,
        )
        hybrid_preds.append(h.verdict)

    return {
        "dataset": "handwritten_cases.csv",
        "rules_only": compute_system_metrics(records, rules_preds),
        "ml_only": compute_system_metrics(records, ml_preds),
        "hybrid": compute_system_metrics(records, hybrid_preds),
    }


def eval_heldout(registry: ModelRegistry) -> dict[str, Any]:
    df = pd.read_csv(DATA_DIR / "eval_set.csv")
    records = []
    rules_preds, ml_preds, hybrid_preds = [], [], []

    modality_to_channel = {
        "sms": "sms",
        "conversation": "whatsapp",
        "call": "phone_call",
    }

    for i, row in enumerate(df.to_dict(orient="records")):
        channel = modality_to_channel.get(str(row["modality"]), "whatsapp")
        rec = {
            "id": f"eval_{i}",
            "text": str(row["text"]),
            "label": int(row["label"]),
            "category": str(row["category"]),
            "channel": channel,
        }
        records.append(rec)

        r = analyze_rules(rec["text"], channel=channel)
        if r.legit_warning_detected or len(r.tactics) == 0:
            rules_preds.append("looks_ok")
        elif r.has_high_severity or r.rule_score >= 0.45:
            rules_preds.append("likely_scam")
        else:
            rules_preds.append("be_careful")

        m = registry.predict(rec["text"], channel=channel)
        if m.predicted_class == "unavailable":
            ml_preds.append("not_sure")
        elif m.predicted_class == "scam":
            ml_preds.append("likely_scam" if m.score >= 0.70 else "be_careful")
        else:
            ml_preds.append("looks_ok")

        h = analyze_message(
            AnalyzeRequest(text=rec["text"], channel=channel),
            registry=registry,
            use_llm=False,
            use_urlhaus=False,
        )
        hybrid_preds.append(h.verdict)

    return {
        "dataset": "eval_set.csv",
        "rules_only": compute_system_metrics(records, rules_preds),
        "ml_only": compute_system_metrics(records, ml_preds),
        "hybrid": compute_system_metrics(records, hybrid_preds),
    }


def render_eval_md(report: dict[str, Any]) -> str:
    lines = [
        "# PAUSE Evaluation Report",
        "",
        f"Generated at: `{report['generated_at_utc']}` (offline mode: Rules + ML, `use_llm=False`).",
        "",
        "`not_sure` verdicts are tracked separately rather than forced into scam/legit binary counts.",
        "",
    ]
    for section_key in ("handwritten", "heldout"):
        sec = report[section_key]
        lines.extend([
            f"## {sec['dataset']}",
            "",
            "| Engine | Decided / Total | Not Sure | Accuracy | Precision | Scam Recall | F1 | Legit FPR | TN / FP / FN / TP |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---|",
        ])
        for eng in ("rules_only", "ml_only", "hybrid"):
            m = sec[eng]
            cm = m["confusion_matrix"]
            lines.append(
                f"| `{eng}` | {m['decided_cases']}/{m['total_cases']} | {m['not_sure_count']} | "
                f"{m['accuracy_on_decided']:.4f} | {m['precision']:.4f} | {m['scam_recall_on_decided']:.4f} | "
                f"{m['f1_on_decided']:.4f} | {m['legit_fpr_on_decided']:.4f} | "
                f"{cm['tn']} / {cm['fp']} / {cm['fn']} / {cm['tp']} |"
            )
        lines.append("")
        hyb = sec["hybrid"]
        lines.append(f"### Hybrid Missed Scams (`{sec['dataset']}`)")
        if not hyb["missed_scams"]:
            lines.append("- None")
        else:
            for item in hyb["missed_scams"]:
                lines.append(f"- `{item['id']}` ({item['category']}, pred={item['pred']}): {item['text']}")
        lines.append("")
        lines.append(f"### Hybrid False Alarms (`{sec['dataset']}`)")
        if not hyb["false_alarms"]:
            lines.append("- None")
        else:
            for item in hyb["false_alarms"]:
                lines.append(f"- `{item['id']}` ({item['category']}, pred={item['pred']}): {item['text']}")
        lines.append("")

    return "\n".join(lines)


def main() -> None:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    registry = ModelRegistry()

    hw_res = eval_handwritten(registry)
    ev_res = eval_heldout(registry)

    report = {
        "generated_at_utc": datetime.now(timezone.utc).isoformat(),
        "handwritten": hw_res,
        "heldout": ev_res,
    }
    out_json = ARTIFACTS_DIR / "eval_report.json"
    out_json.write_text(json.dumps(report, indent=2), encoding="utf-8")

    out_md = DOCS_DIR / "EVAL.md"
    out_md.write_text(render_eval_md(report), encoding="utf-8")

    for name, sec in [("Handwritten", hw_res), ("Held-out", ev_res)]:
        print(f"=== {name} ({sec['dataset']}) ===")
        for eng in ("rules_only", "ml_only", "hybrid"):
            m = sec[eng]
            print(
                f"  {eng:10s} | F1={m['f1_on_decided']:.4f} | Recall={m['scam_recall_on_decided']:.4f} "
                f"| FPR={m['legit_fpr_on_decided']:.4f} | not_sure={m['not_sure_count']}"
            )
    print(f"Wrote {out_json} and {out_md}")


if __name__ == "__main__":
    main()
