"""Train PAUSE ML models on deduplicated splits and export Joblib artifacts + metadata.

Models trained:
1. artifacts/sms_classifier.joblib (Model A: binary SMS/short-text scam detector)
2. artifacts/sms_category_classifier.joblib (Model A2: multiclass scam category classifier)
3. artifacts/conversation_classifier.joblib (Model B: multi-turn conversation classifier)
4. artifacts/call_classifier.joblib (Model C: Hinglish call transcript classifier)
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.pipeline import FeatureUnion, Pipeline

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
ARTIFACTS_DIR = ROOT / "artifacts"
SEED = 42


def build_pipeline(C: float = 1.0, max_word_features: int = 15000, max_char_features: int = 15000) -> Pipeline:
    features = FeatureUnion(
        [
            (
                "word_tfidf",
                TfidfVectorizer(
                    analyzer="word",
                    ngram_range=(1, 2),
                    max_features=max_word_features,
                    sublinear_tf=True,
                    strip_accents="unicode",
                    dtype=np.float32,
                ),
            ),
            (
                "char_tfidf",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    max_features=max_char_features,
                    sublinear_tf=True,
                    dtype=np.float32,
                ),
            ),
        ]
    )
    clf = LogisticRegression(
        C=C,
        class_weight="balanced",
        max_iter=1000,
        random_state=SEED,
        solver="lbfgs",
    )
    return Pipeline([("features", features), ("clf", clf)])


def compute_binary_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, Any]:
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    tn, fp, fn, tp = (int(cm[0, 0]), int(cm[0, 1]), int(cm[1, 0]), int(cm[1, 1]))
    legit_fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
    scam_recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
        "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
        "scam_recall": round(float(scam_recall), 4),
        "legit_fpr": round(float(legit_fpr), 4),
        "confusion_matrix": {"tn": tn, "fp": fp, "fn": fn, "tp": tp},
        "support": {"legit": tn + fp, "scam": tp + fn, "total": len(y_true)},
    }


def train_binary_model(
    name: str,
    modality: str,
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    eval_df: pd.DataFrame,
    artifact_filename: str,
) -> dict[str, Any]:
    tr = train_df[train_df["modality"] == modality].copy()
    va = val_df[val_df["modality"] == modality].copy()
    ev = eval_df[eval_df["modality"] == modality].copy()

    best_c = 1.0
    best_val_f1 = -1.0
    best_model: Pipeline | None = None

    for c_val in [0.5, 1.0, 2.0]:
        pipe = build_pipeline(C=c_val)
        pipe.fit(tr["text"].tolist(), tr["label"].to_numpy())
        val_pred = pipe.predict(va["text"].tolist())
        val_f1 = float(f1_score(va["label"].to_numpy(), val_pred, zero_division=0))
        if val_f1 > best_val_f1:
            best_val_f1 = val_f1
            best_c = c_val
            best_model = pipe

    assert best_model is not None
    # Refit on train+val? Keep pure train fit so val remains strictly model-selection and eval untouched.
    val_metrics = compute_binary_metrics(va["label"].to_numpy(), best_model.predict(va["text"].tolist()))
    eval_metrics = compute_binary_metrics(ev["label"].to_numpy(), best_model.predict(ev["text"].tolist()))

    out_path = ARTIFACTS_DIR / artifact_filename
    joblib.dump(best_model, out_path, compress=3)
    size_mb = round(out_path.stat().st_size / (1024 * 1024), 3)

    print(
        f"[{name}] best_C={best_c} | val_F1={val_metrics['f1']} | "
        f"eval_Acc={eval_metrics['accuracy']} eval_F1={eval_metrics['f1']} "
        f"scam_recall={eval_metrics['scam_recall']} legit_FPR={eval_metrics['legit_fpr']} "
        f"({size_mb} MB)"
    )

    return {
        "model_name": name,
        "modality": modality,
        "artifact": artifact_filename,
        "artifact_size_mb": size_mb,
        "best_C": best_c,
        "train_rows": int(len(tr)),
        "val_rows": int(len(va)),
        "eval_rows": int(len(ev)),
        "val_metrics": val_metrics,
        "eval_metrics": eval_metrics,
        "score_note": "Raw LogisticRegression predict_proba score (uncalibrated confidence score, not a calibrated real-world probability).",
    }


def train_category_model(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    eval_df: pd.DataFrame,
) -> dict[str, Any]:
    """Train multiclass scam-type classifier on fine-grained labeled scam rows."""
    excluded = {"legit", "general_scam_spam"}
    tr = train_df[(train_df["label"] == 1) & (~train_df["category"].isin(excluded)) & (train_df["modality"] == "sms")].copy()
    va = val_df[(val_df["label"] == 1) & (~val_df["category"].isin(excluded)) & (val_df["modality"] == "sms")].copy()
    ev = eval_df[(eval_df["label"] == 1) & (~eval_df["category"].isin(excluded)) & (eval_df["modality"] == "sms")].copy()

    # Keep only categories with >= 20 training examples so classifier is reliable
    valid_cats = tr["category"].value_counts()
    keep_cats = set(valid_cats[valid_cats >= 20].index)
    tr = tr[tr["category"].isin(keep_cats)].copy()
    va = va[va["category"].isin(keep_cats)].copy()
    ev = ev[ev["category"].isin(keep_cats)].copy()

    best_c = 1.0
    best_val_f1 = -1.0
    best_model: Pipeline | None = None

    for c_val in [0.5, 1.0, 2.0]:
        pipe = build_pipeline(C=c_val, max_word_features=12000, max_char_features=12000)
        pipe.fit(tr["text"].tolist(), tr["category"].tolist())
        val_pred = pipe.predict(va["text"].tolist())
        val_f1 = float(f1_score(va["category"].tolist(), val_pred, average="macro", zero_division=0))
        if val_f1 > best_val_f1:
            best_val_f1 = val_f1
            best_c = c_val
            best_model = pipe

    assert best_model is not None
    ev_pred = best_model.predict(ev["text"].tolist())
    ev_report = classification_report(ev["category"].tolist(), ev_pred, output_dict=True, zero_division=0)

    out_path = ARTIFACTS_DIR / "sms_category_classifier.joblib"
    joblib.dump(best_model, out_path, compress=3)
    size_mb = round(out_path.stat().st_size / (1024 * 1024), 3)

    macro_f1 = round(float(ev_report["macro avg"]["f1-score"]), 4)
    acc = round(float(ev_report["accuracy"]), 4)
    print(f"[sms_category_classifier] classes={sorted(keep_cats)} | eval_Acc={acc} macro_F1={macro_f1} ({size_mb} MB)")

    return {
        "model_name": "sms_category_classifier",
        "modality": "sms_scam_only",
        "artifact": "sms_category_classifier.joblib",
        "artifact_size_mb": size_mb,
        "best_C": best_c,
        "classes": sorted(keep_cats),
        "train_rows": int(len(tr)),
        "val_rows": int(len(va)),
        "eval_rows": int(len(ev)),
        "eval_accuracy": acc,
        "eval_macro_f1": macro_f1,
        "per_category": {
            c: {
                "precision": round(float(ev_report[c]["precision"]), 4),
                "recall": round(float(ev_report[c]["recall"]), 4),
                "f1": round(float(ev_report[c]["f1-score"]), 4),
                "support": int(ev_report[c]["support"]),
            }
            for c in sorted(keep_cats)
            if c in ev_report
        },
    }


def main() -> None:
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    train_df = pd.read_csv(DATA_DIR / "train.csv")
    val_df = pd.read_csv(DATA_DIR / "val.csv")
    eval_df = pd.read_csv(DATA_DIR / "eval_set.csv")

    models_meta = {}
    models_meta["sms_classifier"] = train_binary_model(
        name="sms_classifier",
        modality="sms",
        train_df=train_df,
        val_df=val_df,
        eval_df=eval_df,
        artifact_filename="sms_classifier.joblib",
    )
    models_meta["conversation_classifier"] = train_binary_model(
        name="conversation_classifier",
        modality="conversation",
        train_df=train_df,
        val_df=val_df,
        eval_df=eval_df,
        artifact_filename="conversation_classifier.joblib",
    )
    models_meta["call_classifier"] = train_binary_model(
        name="call_classifier",
        modality="call",
        train_df=train_df,
        val_df=val_df,
        eval_df=eval_df,
        artifact_filename="call_classifier.joblib",
    )
    models_meta["sms_category_classifier"] = train_category_model(train_df, val_df, eval_df)

    metadata = {
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "random_seed": SEED,
        "algorithm": "TF-IDF (word 1-2 + char_wb 3-5) + LogisticRegression(class_weight='balanced')",
        "models": models_meta,
    }
    meta_path = ARTIFACTS_DIR / "model_metadata.json"
    meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    print(f"Wrote {meta_path}")


if __name__ == "__main__":
    main()
