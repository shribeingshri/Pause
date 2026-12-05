"""Tests for FastAPI endpoints, validation, security headers, and rate limiting."""

from __future__ import annotations

from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.security import rate_limiter

client = TestClient(app)


def test_healthz_endpoint():
    rate_limiter.reset()
    resp = client.get("/healthz")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["models_loaded"]["sms_classifier"] is True
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"


def test_examples_and_pages():
    rate_limiter.reset()
    ex = client.get("/api/examples")
    assert ex.status_code == 200
    assert len(ex.json()) >= 8

    for page in ("/", "/privacy", "/eval", "/install"):
        r = client.get(page)
        assert r.status_code == 200
        assert "text/html" in r.headers["content-type"]

    zip_resp = client.get("/static/downloads/pause-chrome-extension.zip")
    assert zip_resp.status_code == 200
    assert len(zip_resp.content) > 1000

    ev = client.get("/api/eval")
    assert ev.status_code == 200


def test_analyze_endpoint_scam_and_legit():
    rate_limiter.reset()
    scam_resp = client.post(
        "/api/analyze",
        json={
            "text": "Your bank account will be blocked. Share your OTP immediately.",
            "channel": "whatsapp",
            "sender": "Unknown number",
        },
    )
    assert scam_resp.status_code == 200
    scam_data = scam_resp.json()
    assert scam_data["verdict"] == "likely_scam"
    assert len(scam_data["tactics"]) >= 1

    legit_resp = client.post(
        "/api/analyze",
        json={
            "text": "HDFC Bank: 482910 is your OTP for Rs 1,250.00 transaction. NEVER share this OTP with anyone.",
            "channel": "sms",
        },
    )
    assert legit_resp.status_code == 200
    assert legit_resp.json()["verdict"] == "looks_ok"

    with patch("app.analyzer.check_urls_with_urlhaus", return_value=[]):
        gmail_resp = client.post(
            "/api/analyze",
            json={
                "text": "Subject: Urgent KYC Alert\n\nDear user, click http://sbi-kyc.xyz and share your OTP immediately.",
                "channel": "gmail",
                "sender": "alert@sbi-kyc.xyz",
            },
        )
    assert gmail_resp.status_code == 200
    assert gmail_resp.json()["verdict"] == "likely_scam"


def test_analyze_whatsapp_hinglish_links_and_legit_otp_warning():
    rate_limiter.reset()
    hinglish_scam = client.post(
        "/api/analyze",
        json={
            "text": "Sir aapka SBI KYC aaj raat band ho jayega. Apna OTP abhi share karo warna account block ho jayega.",
            "channel": "whatsapp",
        },
    )
    assert hinglish_scam.status_code == 200
    assert hinglish_scam.json()["verdict"] == "likely_scam"

    with patch("app.analyzer.check_urls_with_urlhaus", return_value=[]):
        link_scam = client.post(
            "/api/analyze",
            json={
                "text": "India Post: Pay Rs 25 re-delivery fee at https://indiapost-track-fee.top within 12 hours or item will be returned.",
                "channel": "whatsapp",
            },
        )
    assert link_scam.status_code == 200
    link_data = link_scam.json()
    assert link_data["verdict"] == "likely_scam"
    assert any(t["id"] == "link_or_download" for t in link_data["tactics"])

    legit_wa = client.post(
        "/api/analyze",
        json={
            "text": "HDFC Bank: 482910 is your OTP for Rs 1,250.00. NEVER share this OTP with anyone.",
            "channel": "whatsapp",
        },
    )
    assert legit_wa.status_code == 200
    assert legit_wa.json()["verdict"] == "looks_ok"

    empty_wa = client.post("/api/analyze", json={"text": "   ", "channel": "whatsapp"})
    assert empty_wa.status_code == 422


def test_analyze_input_validation_rejects_empty_and_oversized():
    rate_limiter.reset()
    r1 = client.post("/api/analyze", json={"text": "   ", "channel": "sms"})
    assert r1.status_code == 422

    r2 = client.post("/api/analyze", json={"text": "a" * 6001, "channel": "sms"})
    assert r2.status_code == 422


def test_whatsapp_link_endpoint():
    rate_limiter.reset()
    resp = client.post("/api/whatsapp-link", json={"message": "Can you check this message?"})
    assert resp.status_code == 200
    assert resp.json()["url"] == "https://wa.me/?text=Can%20you%20check%20this%20message%3F"


def test_rate_limiting_returns_429():
    rate_limiter.reset()
    orig_max = rate_limiter.max_requests
    rate_limiter.max_requests = 3
    try:
        for _ in range(3):
            r = client.post("/api/whatsapp-link", json={"message": "hello"})
            assert r.status_code == 200
        blocked = client.post("/api/whatsapp-link", json={"message": "hello"})
        assert blocked.status_code == 429
    finally:
        rate_limiter.max_requests = orig_max
        rate_limiter.reset()
