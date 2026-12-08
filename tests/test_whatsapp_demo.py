"""Integration tests for the /whatsapp-demo route and real backend analysis of all 10 scenarios."""

from __future__ import annotations

from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.schemas import URLIntelligenceItem
from app.security import rate_limiter

client = TestClient(app)


def test_whatsapp_demo_route_and_prototype_disclosure():
    rate_limiter.reset()
    resp = client.get("/whatsapp-demo")
    assert resp.status_code == 200
    assert "text/html" in resp.headers["content-type"]
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"

    html = resp.text
    assert "PAUSE WhatsApp Simulator — Interactive prototype" in html
    assert (
        "This prototype demonstrates how PAUSE could analyse incoming WhatsApp messages "
        "and provide contextual scam warnings. Real WhatsApp integration is a proposed future implementation."
    ) in html
    assert "Start Live Demo" in html
    assert "/static/whatsapp_demo.js" in html
    assert "/static/whatsapp_demo.css" in html


def test_all_10_simulator_scenarios_against_real_backend_pipeline():
    """Verify all 7 scam scenarios and 3 legitimate scenarios produce accurate real backend verdicts."""
    rate_limiter.reset()

    scam_scenarios = [
        (
            "scholarship_scam",
            "+91-90154-88210",
            "Congratulations! You have won Rs 45,000 scholarship grant. Pay Rs 1,499 processing fee immediately at http://pm-scholarship-verify.xyz before 6 PM or your seat will be cancelled.",
        ),
        (
            "bank_kyc_scam",
            "+91-88261-40912",
            "HDFC Alert: Your KYC has expired and your bank account will be frozen tonight. Click http://hdfc-kyc-update.xyz immediately and enter your netbanking password and OTP to reactivate.",
        ),
        (
            "upi_pin_theft",
            "+91-97112-65309",
            "I have sent a payment link on Google Pay. Open it urgently and enter your UPI PIN to receive Rs 12,000 into your bank account.",
        ),
        (
            "parcel_delivery_scam",
            "+91-70429-11834",
            "India Post: Your parcel could not be delivered due to incomplete address. Pay Rs 25 re-delivery fee at https://indiapost-track-fee.top within 12 hours or item will be returned.",
        ),
        (
            "otp_harvesting",
            "+91-93108-77421",
            "Your card account will be blocked unless cancelled right away. Share your 6-digit OTP immediately so we can reverse the payment.",
        ),
        (
            "job_fee_scam",
            "+91-81305-22910",
            "Congratulations! Earn Rs 4,500 daily from home just by liking videos. Join our Telegram @hr_task_earn and pay Rs 999 registration fee to start today.",
        ),
        (
            "hinglish_bank_fraud",
            "+91-99581-33042",
            "Sir aapka SBI KYC aaj raat band ho jayega. Apna OTP abhi share karo warna account block ho jayega aur kisi ko mat batana.",
        ),
    ]

    legit_scenarios = [
        (
            "legit_family",
            "Maa",
            "Hey Maa's champ, glad you reached Pune safely! Eat warm dinner on time and call me around 9 PM after unpacking.",
        ),
        (
            "legit_bank_alert",
            "AX-AXISBK",
            "Axis Bank: Acct XX4521 debited with INR 849.00 on 05-Dec-26 at BigBasket. Avl Bal INR 24,150.40. Call 18604195555 if not done by you.",
        ),
        (
            "legit_otp_warning",
            "HD-HDFCBK",
            "HDFC Bank: 482910 is your OTP for Rs 1,250.00 transaction at Amazon India. Valid for 10 mins. NEVER share this OTP with anyone including bank staff.",
        ),
    ]

    with patch("app.analyzer.check_urls_with_urlhaus", return_value=[]):
        for scenario_id, sender, text in scam_scenarios:
            resp = client.post(
                "/api/analyze",
                json={"text": text, "channel": "whatsapp", "sender": sender},
            )
            assert resp.status_code == 200, f"Failed HTTP on {scenario_id}"
            data = resp.json()
            assert data["verdict"] == "likely_scam", f"Expected likely_scam for {scenario_id}, got {data['verdict']}"
            assert len(data["tactics"]) >= 1, f"Expected tactics for {scenario_id}"
            for phrase in data["evidence_phrases"]:
                assert phrase in text

        for scenario_id, sender, text in legit_scenarios:
            resp = client.post(
                "/api/analyze",
                json={"text": text, "channel": "whatsapp", "sender": sender},
            )
            assert resp.status_code == 200, f"Failed HTTP on {scenario_id}"
            data = resp.json()
            assert data["verdict"] == "looks_ok", f"Expected looks_ok for {scenario_id}, got {data['verdict']}"


def test_whatsapp_simulator_urlhaus_match_and_no_result_states():
    rate_limiter.reset()

    # 1. URLhaus match_found state
    match_item = [
        URLIntelligenceItem(
            url="http://pm-scholarship-verify.xyz",
            hostname="pm-scholarship-verify.xyz",
            match_status="match_found",
            threat_type="malware_download",
            url_status="online",
            message="Known malware-distribution URL detected.",
        )
    ]
    with patch("app.analyzer.check_urls_with_urlhaus", return_value=match_item):
        r_match = client.post(
            "/api/analyze",
            json={
                "text": "Download scholarship form at http://pm-scholarship-verify.xyz",
                "channel": "whatsapp",
                "sender": "+91-90154-88210",
                "allow_url_reputation": True,
            },
        )
    assert r_match.status_code == 200
    d_match = r_match.json()
    assert d_match["verdict"] == "likely_scam"
    assert d_match["url_intelligence"][0]["match_status"] == "match_found"

    # 2. URLhaus not_found state must NEVER claim the URL is safe
    no_res_item = [
        URLIntelligenceItem(
            url="https://unknown-portal-check.org/apply",
            hostname="unknown-portal-check.org",
            match_status="not_found",
            message="URL not found in URLhaus database.",
        )
    ]
    with patch("app.analyzer.check_urls_with_urlhaus", return_value=no_res_item):
        r_not_found = client.post(
            "/api/analyze",
            json={
                "text": "Check portal https://unknown-portal-check.org/apply",
                "channel": "whatsapp",
                "allow_url_reputation": True,
            },
        )
    assert r_not_found.status_code == 200
    d_nf = r_not_found.json()
    assert d_nf["url_intelligence"][0]["match_status"] == "not_found"
    assert "safe" not in d_nf["url_intelligence"][0]["message"].lower()
