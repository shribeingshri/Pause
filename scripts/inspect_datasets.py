"""Safely inspect all raw dataset directories and write docs/DATA_NOTES.md.

Never executes code or loads pickle files from raw datasets.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"


def safe_read_scam_dataset() -> dict[str, Any]:
    d = ROOT / "scam-dataset"
    if not d.exists():
        return {"present": False, "path": str(d)}
    files = sorted(p.name for p in d.iterdir() if p.is_file())
    df = pd.read_csv(d / "sentinel_dataset_multiclass.csv")
    return {
        "present": True,
        "folder": "scam-dataset/",
        "primary_file": "sentinel_dataset_multiclass.csv",
        "all_files": files,
        "notes": "Contains scam_classifier_baseline.pkl which is NEVER loaded for security.",
        "rows": int(len(df)),
        "unique_texts": int(df["text"].nunique()),
        "columns": list(df.columns),
        "nulls": {k: int(v) for k, v in df.isna().sum().to_dict().items()},
        "label_counts": {str(k): int(v) for k, v in df["label"].value_counts().to_dict().items()},
        "category_counts": {str(k): int(v) for k, v in df["category_name"].value_counts().to_dict().items()},
        "languages": "English (Indian financial/government context)",
        "nature": "Curated/synthetic multi-class Indian scam & legit SMS/message corpus",
        "intended_use": "SMS & short-text binary classification + multiclass scam category classification",
    }


def safe_read_india_spam_sms() -> dict[str, Any]:
    d = ROOT / "india-spam-sms"
    if not d.exists():
        return {"present": False, "path": str(d)}
    p = d / "data" / "train-00000-of-00001.parquet"
    df = pd.read_parquet(p)
    return {
        "present": True,
        "folder": "india-spam-sms/",
        "primary_file": "data/train-00000-of-00001.parquet",
        "rows": int(len(df)),
        "unique_texts": int(df["text"].nunique()),
        "columns": list(df.columns),
        "nulls": {k: int(v) for k, v in df.isna().sum().to_dict().items()},
        "label_counts": {str(k): int(v) for k, v in df["label"].value_counts().to_dict().items()},
        "languages": "English (Indian SMS patterns: Aadhaar, UPI, bank alerts, local names)",
        "nature": "Indian SMS spam/ham dataset (contains ~780 exact duplicates)",
        "intended_use": "SMS & short-text binary classification (Indian context)",
    }


def safe_read_scamshield_in() -> dict[str, Any]:
    d = ROOT / "ScamShield-IN"
    if not d.exists():
        return {"present": False, "path": str(d)}
    p = d / "data" / "train_0.jsonl"
    rows = []
    with p.open("r", encoding="utf-8") as f:
        for line in f:
            if line.strip():
                rows.append(json.loads(line))
    df = pd.DataFrame(rows)
    valid = df[df["label"].isin(["legit", "fraud"]) & df["message"].notna()]
    return {
        "present": True,
        "folder": "ScamShield-IN/",
        "primary_file": "data/train_0.jsonl",
        "rows": int(len(df)),
        "valid_labeled_rows": int(len(valid)),
        "unlabeled_or_null_message_rows": int(len(df) - len(valid)),
        "unique_valid_messages": int(valid["message"].nunique()),
        "columns": list(df.columns),
        "nulls": {k: int(v) for k, v in df.isna().sum().to_dict().items()},
        "label_counts_valid": {str(k): int(v) for k, v in valid["label"].value_counts().to_dict().items()},
        "fraud_type_counts": {str(k): int(v) for k, v in valid["fraud_type"].value_counts(dropna=True).to_dict().items()},
        "languages": "English (Indian telecom/KYC/UPI/loan messages)",
        "nature": "Mixed JSONL: 578 labeled SMS fraud/legit examples + 7,488 unlabeled general instruction/medical rows (filtered out)",
        "intended_use": "SMS binary & scam category enrichment (only 578 labeled rows used)",
    }


def safe_read_hinglish_calls() -> dict[str, Any]:
    d = ROOT / "hinglish-call-dataset"
    if not d.exists():
        return {"present": False, "path": str(d)}
    p = d / "India_Cyber_Scam_Hinglish_Dataset.csv"
    df = pd.read_csv(p)
    return {
        "present": True,
        "folder": "hinglish-call-dataset/",
        "primary_file": "India_Cyber_Scam_Hinglish_Dataset.csv",
        "rows": int(len(df)),
        "unique_texts": int(df["text"].nunique()),
        "columns": list(df.columns),
        "nulls": {k: int(v) for k, v in df.isna().sum().to_dict().items()},
        "label_counts": {str(k): int(v) for k, v in df["label"].value_counts().to_dict().items()},
        "scam_category_counts": {str(k): int(v) for k, v in df["scam_category"].value_counts().to_dict().items()},
        "languages": "Hinglish (Romanized Hindi + English)",
        "nature": "Heavily oversampled/templated synthetic call snippets (10,000 rows from 743 unique texts; must deduplicate before splitting)",
        "intended_use": "Model C — Hinglish call transcript classifier (trained strictly on deduplicated unique texts)",
    }


def safe_read_uci_sms() -> dict[str, Any]:
    expected = ROOT / "uci-sms-spam"
    actual = ROOT / "sms+spam+collection"
    d = actual if actual.exists() else expected
    if not d.exists():
        return {"present": False, "path": f"{expected} or {actual}"}
    p = d / "SMSSpamCollection"
    df = pd.read_csv(p, sep="\t", header=None, names=["label", "text"], quoting=3)
    return {
        "present": True,
        "folder": f"{d.name}/ (expected uci-sms-spam/ in prompt; actual folder on disk is {d.name}/)",
        "primary_file": "SMSSpamCollection",
        "rows": int(len(df)),
        "unique_texts": int(df["text"].nunique()),
        "columns": ["label (implicit tab col 0)", "text (implicit tab col 1)"],
        "nulls": {k: int(v) for k, v in df.isna().sum().to_dict().items()},
        "label_counts": {str(k): int(v) for k, v in df["label"].value_counts().to_dict().items()},
        "languages": "English (UK/Singapore SMS)",
        "nature": "Real-world classic SMS spam/ham baseline (tab-separated, no header)",
        "intended_use": "Model A — SMS & short-text binary classification baseline",
    }


def safe_read_scammer_conv() -> dict[str, Any]:
    d = ROOT / "scammer-conversation"
    if not d.exists():
        return {"present": False, "path": str(d)}
    p = d / "gen_conver_noIdentifier_1000.csv"
    df = pd.read_csv(p)
    return {
        "present": True,
        "folder": "scammer-conversation/",
        "primary_file": "gen_conver_noIdentifier_1000.csv",
        "rows": int(len(df)),
        "unique_texts": int(df["conversation"].nunique()),
        "columns": list(df.columns),
        "nulls": {k: int(v) for k, v in df.isna().sum().to_dict().items()},
        "label_counts": {str(k): int(v) for k, v in df["label"].value_counts().to_dict().items()},
        "languages": "English",
        "nature": "Synthetic two-party conversation transcripts (758 unique out of 1,000 rows)",
        "intended_use": "Model B — Multi-turn conversation classifier",
    }


def safe_read_scam_dialogue() -> dict[str, Any]:
    d = ROOT / "scam-dialogue"
    if not d.exists():
        return {"present": False, "path": str(d)}
    p = d / "scam-dialogue_all.csv"
    df = pd.read_csv(p)
    return {
        "present": True,
        "folder": "scam-dialogue/",
        "primary_file": "scam-dialogue_all.csv",
        "rows": int(len(df)),
        "unique_texts": int(df["dialogue"].nunique()),
        "columns": list(df.columns),
        "nulls": {k: int(v) for k, v in df.isna().sum().to_dict().items()},
        "label_counts": {str(k): int(v) for k, v in df["label"].value_counts().to_dict().items()},
        "type_counts": {str(k): int(v) for k, v in df["type"].value_counts().to_dict().items()},
        "languages": "English",
        "nature": "Synthetic multi-turn caller/receiver scam & normal dialogues across 8 scenarios",
        "intended_use": "Model B — Multi-turn conversation classifier",
    }


def compute_cross_dataset_overlaps() -> dict[str, int]:
    def norm(s: pd.Series) -> set[str]:
        return set(s.dropna().astype(str).str.strip().str.lower())

    sets: dict[str, set[str]] = {}
    if (ROOT / "scam-dataset" / "sentinel_dataset_multiclass.csv").exists():
        sets["scam-dataset"] = norm(pd.read_csv(ROOT / "scam-dataset" / "sentinel_dataset_multiclass.csv")["text"])
    if (ROOT / "india-spam-sms" / "data" / "train-00000-of-00001.parquet").exists():
        sets["india-spam-sms"] = norm(pd.read_parquet(ROOT / "india-spam-sms" / "data" / "train-00000-of-00001.parquet")["text"])
    uci_path = ROOT / "sms+spam+collection" / "SMSSpamCollection"
    if uci_path.exists():
        sets["sms+spam+collection"] = norm(
            pd.read_csv(uci_path, sep="\t", header=None, names=["label", "text"], quoting=3)["text"]
        )
    if (ROOT / "ScamShield-IN" / "data" / "train_0.jsonl").exists():
        rows = [json.loads(l) for l in (ROOT / "ScamShield-IN" / "data" / "train_0.jsonl").open(encoding="utf-8") if l.strip()]
        df = pd.DataFrame(rows)
        valid = df[df["label"].isin(["legit", "fraud"]) & df["message"].notna()]
        sets["ScamShield-IN"] = norm(valid["message"])

    overlaps = {}
    keys = list(sets.keys())
    for i in range(len(keys)):
        for j in range(i + 1, len(keys)):
            a, b = keys[i], keys[j]
            overlaps[f"{a} <-> {b}"] = len(sets[a] & sets[b])
    return overlaps


def render_markdown(summaries: list[dict[str, Any]], overlaps: dict[str, int]) -> str:
    lines = [
        "# PAUSE Dataset Inspection Notes",
        "",
        "Generated directly from inspecting the raw files in the workspace. No `.pkl` files were loaded.",
        "",
        "## Folder Name Check",
        "",
        "- Expected `uci-sms-spam/` is stored locally as `sms+spam+collection/` (`SMSSpamCollection`, tab-separated with no header).",
        "- All other 6 expected directories exist with their expected names.",
        "",
        "## Dataset Summary Table",
        "",
        "| Dataset | Rows | Unique Texts | Modality | Language | Notes |",
        "|---|---:|---:|---|---|---|",
    ]
    for s in summaries:
        if not s.get("present"):
            lines.append(f"| {s.get('path')} | MISSING | - | - | - | Folder not found |")
            continue
        uniq = s.get("unique_texts") or s.get("unique_valid_messages", "-")
        lines.append(
            f"| `{s['folder']}` | {s['rows']:,} | {uniq:,} | {s['intended_use'].split('—')[0].strip()} | {s['languages']} | {s['nature']} |"
        )

    lines.extend(["", "## Detailed Findings per Dataset", ""])
    for s in summaries:
        if not s.get("present"):
            lines.append(f"### Missing: {s.get('path')}\n")
            continue
        lines.append(f"### `{s['folder']}` (`{s['primary_file']}`)")
        lines.append("")
        for k, v in s.items():
            if k in {"present", "folder", "primary_file"}:
                continue
            lines.append(f"- **{k}**: `{json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else v}`")
        lines.append("")

    lines.extend(["## Cross-Dataset Exact Normalized Overlap", ""])
    for k, v in overlaps.items():
        lines.append(f"- **{k}**: {v} overlapping texts")
    lines.extend([
        "",
        "## Key Data Engineering Decisions",
        "",
        "1. **Filter `ScamShield-IN`**: Drop the 7,488 rows where `label` is `None` or `message` is null; retain only the 578 verified `legit`/`fraud` SMS rows.",
        "2. **Deduplicate `hinglish-call-dataset` before splitting**: It has 10,000 rows derived from only 743 unique texts; splitting before deduplication would cause severe train/test leakage.",
        "3. **Group split by normalized text (`norm_key`)**: All splits (70% train / 15% val / 15% eval) are grouped by normalized text (lowercased, URLs/digits/punctuation stripped) within each modality so exact and near-duplicates never span train and eval.",
        "4. **Separate models per modality**: Train Model A (`sms_classifier` + `sms_category_classifier`) on SMS/short messages, Model B (`conversation_classifier`) on multi-turn dialogues, and Model C (`call_classifier`) on deduplicated Hinglish call transcripts.",
        "5. **Security**: Treat all dataset text as untrusted data; ignore `scam-dataset/scam_classifier_baseline.pkl`.",
        "",
    ])
    return "\n".join(lines)


def main() -> None:
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    summaries = [
        safe_read_scam_dataset(),
        safe_read_india_spam_sms(),
        safe_read_scamshield_in(),
        safe_read_hinglish_calls(),
        safe_read_uci_sms(),
        safe_read_scammer_conv(),
        safe_read_scam_dialogue(),
    ]
    overlaps = compute_cross_dataset_overlaps()
    md = render_markdown(summaries, overlaps)
    out_path = DOCS_DIR / "DATA_NOTES.md"
    out_path.write_text(md, encoding="utf-8")
    print(f"Wrote {out_path}")


if __name__ == "__main__":
    main()
