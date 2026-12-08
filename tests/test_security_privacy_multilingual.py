"""Tests for explicit privacy consent, production security hardening, health probes, and multilingual safety."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.analyzer import analyze_message
from app.config import Settings
from app.language import detect_language, strip_zero_width
from app.main import app
from app.ml import ModelRegistry
from app.schemas import AnalyzeRequest, LLMExplanation, URLIntelligenceItem
from app.security import DailyAPIBudget, SlidingWindowRateLimiter, external_api_budget, rate_limiter
from app.url_extractor import extract_urls

client = TestClient(app)


def test_explicit_consent_prevents_silent_external_calls():
    """Disabling allow_external_ai and allow_url_reputation prevents Gemini and URLhaus calls."""
    external_api_budget.reset()
    req_local_only = AnalyzeRequest(
        text="Click http://suspicious-check.invalid/login and enter OTP",
        channel="whatsapp",
        allow_external_ai=False,
        allow_url_reputation=False,
    )
    with patch("app.analyzer.explain_with_llm") as mock_llm, patch(
        "app.analyzer.check_urls_with_urlhaus"
    ) as mock_urlhaus:
        res = analyze_message(req_local_only, use_llm=True, use_urlhaus=True)

    mock_llm.assert_not_called()
    mock_urlhaus.assert_not_called()
    assert res.external_services_used == []
    assert res.url_status_summary == "suspicious"
    assert "No automated detector can guarantee 100% accuracy" in res.what_this_does_not_prove


def test_enabling_gemini_does_not_enable_urlhaus_and_vice_versa():
    external_api_budget.reset()
    fake_llm = LLMExplanation(
        summary="Asks for OTP via a suspicious link.",
        quoted_phrases=["enter OTP"],
        additional_advice=["Verify via official app."],
    )
    req_gemini_only = AnalyzeRequest(
        text="Click http://example-check.invalid/verify and enter OTP",
        channel="whatsapp",
        allow_external_ai=True,
        allow_url_reputation=False,
    )
    with patch("app.analyzer.explain_with_llm", return_value=fake_llm) as mock_llm, patch(
        "app.analyzer.check_urls_with_urlhaus"
    ) as mock_urlhaus, patch("app.analyzer.get_settings") as mock_settings:
        s = Settings()
        s.gemini_api_key = "dummy-test-key"
        s.llm_provider = "gemini"
        mock_settings.return_value = s
        res = analyze_message(req_gemini_only, use_llm=True, use_urlhaus=True)

    mock_llm.assert_called_once()
    mock_urlhaus.assert_not_called()
    assert res.external_services_used == ["gemini"]


def test_url_status_summary_distinguishes_all_four_states():
    # 1. none
    r_none = analyze_message(AnalyzeRequest(text="Hey Maa reached home safely", channel="whatsapp"), use_llm=False)
    assert r_none.url_status_summary == "none"

    # 2. unknown_unverified (ordinary URL not flagged by rules or URLhaus)
    r_unk = analyze_message(
        AnalyzeRequest(text="Track parcel at https://www.bluedart.com/track", channel="email"),
        use_llm=False,
    )
    assert r_unk.url_status_summary == "unknown_unverified"

    # 3. suspicious (shortener / .xyz)
    r_susp = analyze_message(
        AnalyzeRequest(text="Open https://bit.ly/3fakeLink", channel="sms"),
        use_llm=False,
    )
    assert r_susp.url_status_summary == "suspicious"

    # 4. confirmed_malicious
    match_item = [
        URLIntelligenceItem(
            url="http://evil-drop.invalid/a.exe",
            hostname="evil-drop.invalid",
            match_status="match_found",
            threat_type="malware_download",
            message="Known malware-distribution URL detected.",
        )
    ]
    with patch("app.analyzer.check_urls_with_urlhaus", return_value=match_item):
        r_mal = analyze_message(
            AnalyzeRequest(
                text="Download http://evil-drop.invalid/a.exe",
                channel="whatsapp",
                allow_url_reputation=True,
            ),
            use_llm=False,
        )
    assert r_mal.url_status_summary == "confirmed_malicious"


def test_production_cors_fails_safely_without_explicit_origins(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("ALLOWED_ORIGINS", "*")
    s = Settings()
    with pytest.raises(RuntimeError, match="ALLOWED_ORIGINS"):
        s.validate_production_security()

    monkeypatch.setenv("ALLOWED_ORIGINS", "https://pause.example.com")
    s_ok = Settings()
    s_ok.validate_production_security()


def test_request_body_size_limit_malformed_json_and_url_length():
    rate_limiter.reset()
    # Oversized body (> 32768 bytes) -> 413
    oversized = '{"text": "' + ("a" * 35000) + '", "channel": "sms"}'
    r_big = client.post("/api/analyze", content=oversized, headers={"Content-Type": "application/json"})
    assert r_big.status_code == 413

    # Malformed JSON -> 422 without stack trace
    r_bad = client.post("/api/analyze", content="{not valid json", headers={"Content-Type": "application/json"})
    assert r_bad.status_code == 422
    assert "Traceback" not in r_bad.text

    # Oversized URL ignored by url_extractor
    huge_url = "https://example.invalid/" + ("x" * 2500)
    assert extract_urls(huge_url, max_url_length=2048) == []


def test_daily_api_budget_and_sqlite_rate_limiter(tmp_path: Path):
    budget = DailyAPIBudget(limits={"gemini": 2})
    assert budget.consume("gemini") is True
    assert budget.consume("gemini") is True
    assert budget.consume("gemini") is False
    assert budget.usage("gemini") == 2

    db = tmp_path / "rl.sqlite3"
    rl = SlidingWindowRateLimiter(max_requests=2, window_seconds=60, backend="sqlite", db_path=db)
    assert rl.allow("10.0.0.1") is True
    assert rl.allow("10.0.0.1") is True
    assert rl.allow("10.0.0.1") is False


def test_liveness_and_readiness_health_endpoints():
    rate_limiter.reset()
    r_live = client.get("/healthz/live")
    assert r_live.status_code == 200
    assert r_live.json()["status"] == "alive"

    r_ready = client.get("/healthz/ready")
    assert r_ready.status_code == 200
    assert r_ready.json()["status"] == "ready"
    assert "urlhaus_auth_key" not in r_ready.text.lower()

    # Empty registry -> 503 not_ready
    empty_reg = ModelRegistry(artifacts_dir=Path("/nonexistent-dir-for-test"))
    with patch("app.main.get_model_registry", return_value=empty_reg):
        r_not_ready = client.get("/healthz/ready")
    assert r_not_ready.status_code == 503
    assert r_not_ready.json()["status"] == "not_ready"


def test_multilingual_detection_zero_width_obfuscation_and_uncertainty_guard():
    # Zero-width obfuscation normalization
    obf = "Your O\u200bT\u200bP is needed. Reply with your P\u200bI\u200bN now."
    assert "OTP" in strip_zero_width(obf)
    res_obf = analyze_message(AnalyzeRequest(text=obf, channel="sms"), use_llm=False)
    assert res_obf.verdict != "looks_ok"

    # Script detection
    assert detect_language("मैं सुरक्षित घर पहुँच गया हूँ।").code == "hi"
    assert detect_language("मी सुखरूप घरी पोहोचलो आहे.").code == "mr"
    assert detect_language("நான் பத்திரமாக வீடு வந்துவிட்டேன்.").code == "ta"
    assert detect_language("నేను క్షేమంగా ఇంటికి చేరుకున్నాను.").code == "te"
    assert detect_language("আমি নিরাপদে বাড়ি পৌঁছে গেছি।").code == "bn"
    assert detect_language("Sir aapka account band ho jayega.").code == "hi-Latn"

    # Experimental regional script without rules must return not_sure (never confident looks_ok)
    res_ta = analyze_message(
        AnalyzeRequest(text="நான் பத்திரமாக வீடு வந்துவிட்டேன்.", channel="whatsapp"),
        use_llm=False,
    )
    assert res_ta.verdict == "not_sure"
    assert res_ta.detected_language == "ta"
    assert "experimental" in res_ta.headline.lower()
