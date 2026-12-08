"""Reproducible PAUSE ML & Hybrid Engine Benchmark + Calibration Pipeline.

Evaluates separately:
1. Publicly-sourced held-out test split (`data/eval_set.csv`)
2. Curated synthetic multi-category & multilingual benchmark (`evaluation/data/benchmark_messages.jsonl`)
3. Probability calibration analysis (Raw vs. Platt scaling vs. Isotonic regression)
   fit strictly on `data/val.csv` and evaluated on `data/eval_set.csv`.

Outputs:
- evaluation/reports/benchmark_report.json
- evaluation/reports/benchmark_report.md
"""

from __future__ import annotations

import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.metrics import brier_score_loss
from sklearn.model_selection import GroupShuffleSplit

ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ROOT))

from app.analyzer import analyze_message
from app.ml import ModelRegistry
from app.schemas import AnalyzeRequest

EVAL_DIR = ROOT / "evaluation"
BENCHMARK_PATH = EVAL_DIR / "data" / "benchmark_messages.jsonl"
REPORTS_DIR = EVAL_DIR / "reports"
DATA_DIR = ROOT / "data"


def wilson_ci(successes: int, total: int, z: float = 1.96) -> tuple[float, float] | None:
    """Return 95% Wilson score confidence interval for proportions when total >= 10."""
    if total < 10:
        return None
    p = successes / total
    denom = 1.0 + (z * z) / total
    center = (p + (z * z) / (2.0 * total)) / denom
    half = (z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * total)) / total)) / denom
    return (round(max(0.0, center - half), 4), round(min(1.0, center + half), 4))


def expected_calibration_error(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10) -> float:
    """Compute Expected Calibration Error (ECE) over uniform probability bins."""
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(y_true)
    if n == 0:
        return 0.0
    for i in range(n_bins):
        lo, hi = bins[i], bins[i + 1]
        if i == n_bins - 1:
            mask = (y_prob >= lo) & (y_prob <= hi)
        else:
            mask = (y_prob >= lo) & (y_prob < hi)
        count = int(mask.sum())
        if count == 0:
            continue
        acc = float(y_true[mask].mean())
        conf = float(y_prob[mask].mean())
        ece += (count / n) * abs(acc - conf)
    return round(float(ece), 6)


def evaluate_calibration(registry: ModelRegistry) -> dict[str, Any]:
    """Compare raw vs Platt (sigmoid) vs isotonic calibration fit on val.csv and tested on eval_set.csv."""
    val_path = DATA_DIR / "val.csv"
    eval_path = DATA_DIR / "eval_set.csv"
    if not val_path.exists() or not eval_path.exists() or "sms_classifier" not in registry.models:
        return {"status": "unavailable", "note": "Missing val.csv, eval_set.csv, or sms_classifier."}

    val_df = pd.read_csv(val_path)
    eval_df = pd.read_csv(eval_path)
    va = val_df[val_df["modality"] == "sms"].copy()
    ev = eval_df[eval_df["modality"] == "sms"].copy()

    model = registry.models["sms_classifier"]
    x_va = va["text"].astype(str).tolist()
    y_va = va["label"].to_numpy()
    x_ev = ev["text"].astype(str).tolist()
    y_ev = ev["label"].to_numpy()

    classes = list(model.classes_)
    pos_idx = classes.index(1)

    raw_probs = model.predict_proba(x_ev)[:, pos_idx]
    raw_brier = round(float(brier_score_loss(y_ev, raw_probs)), 6)
    raw_ece = expected_calibration_error(y_ev, raw_probs)

    platt = CalibratedClassifierCV(model, method="sigmoid", cv="prefit")
    platt.fit(x_va, y_va)
    platt_probs = platt.predict_proba(x_ev)[:, list(platt.classes_).index(1)]
    platt_brier = round(float(brier_score_loss(y_ev, platt_probs)), 6)
    platt_ece = expected_calibration_error(y_ev, platt_probs)

    iso = CalibratedClassifierCV(model, method="isotonic", cv="prefit")
    iso.fit(x_va, y_va)
    iso_probs = iso.predict_proba(x_ev)[:, list(iso.classes_).index(1)]
    iso_brier = round(float(brier_score_loss(y_ev, iso_probs)), 6)
    iso_ece = expected_calibration_error(y_ev, iso_probs)

    return {
        "model": "sms_classifier",
        "calibration_fit_split": "data/val.csv (sms modality)",
        "calibration_eval_split": "data/eval_set.csv (sms modality)",
        "eval_rows": int(len(ev)),
        "raw": {"brier_score": raw_brier, "ece_10_bins": raw_ece},
        "platt_sigmoid": {"brier_score": platt_brier, "ece_10_bins": platt_ece},
        "isotonic": {"brier_score": iso_brier, "ece_10_bins": iso_ece},
        "limitation": (
            "Calibration metrics are measured on the same underlying SMS distribution (val -> eval_set). "
            "Because real-world scam campaigns and non-English scripts shift away from training corpora, "
            "PAUSE continues to avoid displaying unverified percentage probabilities in consumer UI."
        ),
    }


def compute_detailed_metrics(records: list[dict[str, Any]], verdicts: list[str]) -> dict[str, Any]:
    tp = fp = tn = fn = not_sure_scam = not_sure_legit = 0
    for rec, pred in zip(records, verdicts):
        y = int(rec["label"])
        if pred == "not_sure":
            if y == 1:
                not_sure_scam += 1
            else:
                not_sure_legit += 1
            continue
        flagged = pred in {"likely_scam", "be_careful"}
        if y == 1 and flagged:
            tp += 1
        elif y == 0 and flagged:
            fp += 1
        elif y == 0 and not flagged:
            tn += 1
        elif y == 1 and not flagged:
            fn += 1

    decided = tp + fp + tn + fn
    pos_dec = tp + fn
    neg_dec = tn + fp
    accuracy = (tp + tn) / decided if decided > 0 else 0.0
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / pos_dec if pos_dec > 0 else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    fpr = fp / neg_dec if neg_dec > 0 else 0.0
    fnr = fn / pos_dec if pos_dec > 0 else 0.0
    legit_rejection_rate = tn / neg_dec if neg_dec > 0 else 0.0

    return {
        "total": len(records),
        "decided": decided,
        "not_sure": not_sure_scam + not_sure_legit,
        "not_sure_breakdown": {"scam": not_sure_scam, "legit": not_sure_legit},
        "accuracy": round(accuracy, 4),
        "accuracy_wilson_95_ci": wilson_ci(tp + tn, decided),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "scam_detection_recall": round(recall, 4),
        "scam_recall_wilson_95_ci": wilson_ci(tp, pos_dec),
        "f1": round(f1, 4),
        "fpr": round(fpr, 4),
        "fnr": round(fnr, 4),
        "legitimate_acceptance_rate": round(legit_rejection_rate, 4),
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
    }


def breakdown_by_field(
    records: list[dict[str, Any]], verdicts: list[str], field: str
) -> dict[str, dict[str, Any]]:
    groups: dict[str, tuple[list[dict[str, Any]], list[str]]] = {}
    for rec, v in zip(records, verdicts):
        key = str(rec.get(field) or "unknown")
        recs_b, preds_b = groups.setdefault(key, ([], []))
        recs_b.append(rec)
        preds_b.append(v)
    return {k: compute_detailed_metrics(r, p) for k, (r, p) in sorted(groups.items())}


def verify_group_split_no_leakage(records: list[dict[str, Any]]) -> dict[str, Any]:
    """Demonstrate leak-free group splitting by campaign_group."""
    groups = [r["campaign_group"] for r in records]
    splitter = GroupShuffleSplit(n_splits=1, test_size=0.3, random_state=42)
    train_idx, test_idx = next(splitter.split(records, groups=groups))
    train_groups = {records[i]["campaign_group"] for i in train_idx}
    test_groups = {records[i]["campaign_group"] for i in test_idx}
    overlap = sorted(train_groups & test_groups)
    return {
        "total_records": len(records),
        "total_campaign_groups": len(set(groups)),
        "train_split_rows": len(train_idx),
        "test_split_rows": len(test_idx),
        "campaign_group_overlap": len(overlap),
    }


def run_benchmark(registry: ModelRegistry | None = None) -> dict[str, Any]:
    reg = registry or ModelRegistry()

    # 1. Curated synthetic benchmark
    bench_records = [
        json.loads(line)
        for line in BENCHMARK_PATH.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    bench_verdicts = [
        analyze_message(
            AnalyzeRequest(text=r["text"], channel=r["channel"]),
            registry=reg,
            use_llm=False,
            use_urlhaus=False,
        ).verdict
        for r in bench_records
    ]

    # 2. Publicly-sourced held-out split (data/eval_set.csv)
    eval_df = pd.read_csv(DATA_DIR / "eval_set.csv")
    modality_to_channel = {"sms": "sms", "conversation": "whatsapp", "call": "phone_call"}
    heldout_records = []
    heldout_verdicts = []
    for row in eval_df.to_dict(orient="records"):
        ch = modality_to_channel.get(str(row.get("modality", "sms")), "sms")
        rec = {
            "text": str(row["text"]),
            "label": int(row["label"]),
            "scam_category": str(row.get("category", "unknown")),
            "language": "hi-Latn" if row.get("modality") == "call" else "en",
            "channel": ch,
            "source_type": str(row.get("source", "public_dataset")),
        }
        heldout_records.append(rec)
        heldout_verdicts.append(
            analyze_message(
                AnalyzeRequest(text=rec["text"], channel=ch),
                registry=reg,
                use_llm=False,
                use_urlhaus=False,
            ).verdict
        )

    calibration = evaluate_calibration(reg)
    group_split_check = verify_group_split_no_leakage(bench_records)

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "note": "Offline evaluation (use_llm=False, use_urlhaus=False). Synthetic benchmark and held-out dataset results are reported separately.",
        "group_split_verification": group_split_check,
        "curated_synthetic_benchmark": {
            "provenance": "pause_benchmark_v1_synthetic (100% synthetic, zero PII)",
            "overall": compute_detailed_metrics(bench_records, bench_verdicts),
            "by_scam_category": breakdown_by_field(bench_records, bench_verdicts, "scam_category"),
            "by_language": breakdown_by_field(bench_records, bench_verdicts, "language"),
            "by_channel": breakdown_by_field(bench_records, bench_verdicts, "channel"),
            "by_obfuscation_type": breakdown_by_field(bench_records, bench_verdicts, "obfuscation_type"),
        },
        "heldout_public_datasets_eval_set": {
            "provenance": "data/eval_set.csv (deduplicated 15% held-out split from workspace corpora)",
            "overall": compute_detailed_metrics(heldout_records, heldout_verdicts),
            "by_channel": breakdown_by_field(heldout_records, heldout_verdicts, "channel"),
            "by_source": breakdown_by_field(heldout_records, heldout_verdicts, "source_type"),
        },
        "calibration_analysis": calibration,
    }
    return report


def write_reports(report: dict[str, Any]) -> None:
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    json_path = REPORTS_DIR / "benchmark_report.json"
    md_path = REPORTS_DIR / "benchmark_report.md"

    json_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    syn = report["curated_synthetic_benchmark"]["overall"]
    pub = report["heldout_public_datasets_eval_set"]["overall"]
    cal = report["calibration_analysis"]

    lines = [
        "# PAUSE Benchmark & Calibration Report",
        "",
        f"Generated: `{report['generated_at']}`",
        "",
        "> **Methodological Separation:** Curated synthetic benchmark results (`evaluation/data/benchmark_messages.jsonl`) "
        "and held-out workspace dataset results (`data/eval_set.csv`) are reported **separately**. "
        "Synthetic cases test edge-case coverage, obfuscation, and multilingual behavior; they do not prove real-world generalization.",
        "",
        "## 1. Overall Summary",
        "",
        "| Suite | Provenance | Total | Decided | Not Sure | Accuracy | Precision | Scam Recall | F1 | FPR | FNR |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        f"| **Curated Synthetic Benchmark** | `100% synthetic` | {syn['total']} | {syn['decided']} | {syn['not_sure']} | {syn['accuracy']:.4f} | {syn['precision']:.4f} | {syn['scam_detection_recall']:.4f} | {syn['f1']:.4f} | {syn['fpr']:.4f} | {syn['fnr']:.4f} |",
        f"| **Held-Out Public Split** | `data/eval_set.csv` | {pub['total']} | {pub['decided']} | {pub['not_sure']} | {pub['accuracy']:.4f} | {pub['precision']:.4f} | {pub['scam_detection_recall']:.4f} | {pub['f1']:.4f} | {pub['fpr']:.4f} | {pub['fnr']:.4f} |",
        "",
        "## 2. Breakdown by Language (Curated Synthetic Benchmark)",
        "",
        "| Language | Total | Decided | Not Sure | Scam Recall | FPR |",
        "|---|---:|---:|---:|---:|---:|",
    ]
    for lang, m in report["curated_synthetic_benchmark"]["by_language"].items():
        lines.append(f"| `{lang}` | {m['total']} | {m['decided']} | {m['not_sure']} | {m['scam_detection_recall']:.4f} | {m['fpr']:.4f} |")

    lines.extend([
        "",
        "## 3. Breakdown by Obfuscation Type (Curated Synthetic Benchmark)",
        "",
        "| Obfuscation Type | Total | Decided | Not Sure | Accuracy |",
        "|---|---:|---:|---:|---:|",
    ])
    for obf, m in report["curated_synthetic_benchmark"]["by_obfuscation_type"].items():
        lines.append(f"| `{obf}` | {m['total']} | {m['decided']} | {m['not_sure']} | {m['accuracy']:.4f} |")

    lines.extend([
        "",
        "## 4. Probability Calibration (`sms_classifier`: `val.csv` -> `eval_set.csv`)",
        "",
    ])
    if cal.get("status") == "unavailable":
        lines.append(f"Unavailable: {cal.get('note')}")
    else:
        lines.extend([
            f"- Evaluated on **{cal['eval_rows']}** held-out SMS rows (calibration fit strictly on `data/val.csv`).",
            "",
            "| Method | Brier Score (lower is better) | ECE 10-bin (lower is better) |",
            "|---|---:|---:|",
            f"| Raw `LogisticRegression.predict_proba` | {cal['raw']['brier_score']} | {cal['raw']['ece_10_bins']} |",
            f"| Platt Scaling (`sigmoid`, `cv='prefit'`) | {cal['platt_sigmoid']['brier_score']} | {cal['platt_sigmoid']['ece_10_bins']} |",
            f"| Isotonic Regression (`cv='prefit'`) | {cal['isotonic']['brier_score']} | {cal['isotonic']['ece_10_bins']} |",
            "",
            f"> **Limitation:** {cal['limitation']}",
        ])

    md_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    report = run_benchmark()
    write_reports(report)
    print(f"Benchmark complete. Reports saved to {REPORTS_DIR}")


if __name__ == "__main__":
    main()
