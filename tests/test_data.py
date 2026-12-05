"""Tests for dataset preparation, label mapping, deduplication, and zero leakage."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from scripts.prepare_data import (
    HINGLISH_CATEGORY_MAP,
    SCAMSHIELD_CATEGORY_MAP,
    SCAM_DATASET_CATEGORY_MAP,
    normalize_text,
)

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"


def test_normalize_text_collapses_urls_and_digits():
    a = normalize_text("HDFC Alert! Click https://bad-kyc.xyz OTP 482910.")
    b = normalize_text("hdfc alert click http://other.top otp 999111")
    assert a == b
    assert "url" in a
    assert "num" in a


def test_label_mappings_cover_expected_categories():
    assert SCAM_DATASET_CATEGORY_MAP["legit"] == "legit"
    assert SCAM_DATASET_CATEGORY_MAP["bank_phishing"] == "kyc_bank"
    assert SCAMSHIELD_CATEGORY_MAP["OTP Phishing"] == "kyc_bank"
    assert HINGLISH_CATEGORY_MAP["police_digital_arrest"] == "authority_digital_arrest"


def test_generated_splits_exist_and_have_no_leakage():
    train = pd.read_csv(DATA_DIR / "train.csv")
    val = pd.read_csv(DATA_DIR / "val.csv")
    ev = pd.read_csv(DATA_DIR / "eval_set.csv")

    assert len(train) > 10000
    assert len(val) > 2000
    assert len(ev) > 2000
    assert set(["text", "label", "category", "source", "modality", "norm_key"]).issubset(train.columns)
    assert set(train["label"].unique()).issubset({0, 1})

    for modality in train["modality"].unique():
        tr_k = set(train[train["modality"] == modality]["norm_key"])
        va_k = set(val[val["modality"] == modality]["norm_key"])
        ev_k = set(ev[ev["modality"] == modality]["norm_key"])
        assert not (tr_k & va_k), f"Leakage between train and val in {modality}"
        assert not (tr_k & ev_k), f"Leakage between train and eval in {modality}"
        assert not (va_k & ev_k), f"Leakage between val and eval in {modality}"


def test_handwritten_cases_file_has_around_40_balanced_cases():
    hw = pd.read_csv(DATA_DIR / "handwritten_cases.csv")
    assert len(hw) >= 40
    assert (hw["label"] == 1).sum() >= 15
    assert (hw["label"] == 0).sum() >= 15
