"""Tests for hybrid analyzer, schema guarantees, quote validation, and LLM fallback."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

from app.analyzer import analyze_message
from app.ml import ModelRegistry
from app.schemas import AnalyzeRequest, LLMExplanation


def test_otp_request_never_returns_looks_ok_even_without_ml(tmp_path: Path):
    empty_reg = ModelRegistry(artifacts_dir=tmp_path)
    req = AnalyzeRequest(
        text="Your bank account will be blocked. Share your OTP with me immediately.",
        channel="whatsapp",
    )
    res = analyze_message(req, registry=empty_reg, use_llm=False)
    assert res.verdict != "looks_ok"
    assert res.verdict == "likely_scam"
    assert res.analysis_mode == "rules"


def test_legitimate_otp_warning_returns_looks_ok():
    req = AnalyzeRequest(
        text="SBI Alert: Do not share your OTP, PIN, CVV or passwords with anyone. SBI never calls or asks for confidential credentials over phone or SMS.",
        channel="sms",
    )
    res = analyze_message(req, use_llm=False)
    assert res.verdict == "looks_ok"


def test_evidence_phrases_are_exact_substrings_and_hallucinated_llm_quotes_are_stripped():
    from app.config import Settings

    text = "HDFC Alert: Your KYC has expired. Click http://hdfc-kyc-update.xyz and enter your OTP."
    req = AnalyzeRequest(text=text, channel="whatsapp", allow_external_ai=True)
    fake_llm = LLMExplanation(
        summary="This asks for your OTP via a non-official .xyz link.",
        quoted_phrases=["http://hdfc-kyc-update.xyz", "THIS PHRASE IS INVENTED BY LLM"],
        additional_advice=["Open your official HDFC app directly."],
    )
    fake_settings = Settings()
    fake_settings.gemini_api_key = "dummy-test-key"
    fake_settings.llm_provider = "gemini"
    with patch("app.analyzer.get_settings", return_value=fake_settings), patch(
        "app.analyzer.explain_with_llm", return_value=fake_llm
    ):
        res = analyze_message(req, use_llm=True, use_urlhaus=False)

    assert "THIS PHRASE IS INVENTED BY LLM" not in res.evidence_phrases
    for phrase in res.evidence_phrases:
        assert phrase in text
    assert "llm" in res.analysis_mode


def test_llm_failure_falls_back_cleanly_to_rules_and_ml():
    req = AnalyzeRequest(
        text="India Post: Pay Rs 25 re-delivery fee at https://indiapost-track-fee.top within 12 hours or item will be returned.",
        channel="sms",
    )
    with patch("app.analyzer.explain_with_llm", return_value=None):
        res = analyze_message(req, use_llm=True, use_urlhaus=False)

    assert res.verdict == "likely_scam"
    assert res.analysis_mode == "rules+ml"
    assert res.whatsapp_share_url.startswith("https://wa.me/?text=")
