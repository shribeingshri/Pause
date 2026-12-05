"""Tests for Layer A rules engine including OTP warning vs OTP request distinction."""

from __future__ import annotations

from app.rules import analyze_rules


def test_otp_request_is_flagged_as_credential_request():
    msg = "Dear customer your SBI account is suspended. Share your 6 digit OTP immediately to stop debit."
    res = analyze_rules(msg, channel="whatsapp")
    ids = {t.id for t in res.tactics}
    assert "credential_request" in ids
    assert res.legit_warning_detected is False
    for t in res.tactics:
        assert t.matched_phrase in msg


def test_otp_safety_warning_is_not_flagged_as_credential_request():
    msg = "HDFC Bank: 482910 is your OTP for Rs 1,250.00 transaction at Amazon India. Valid for 10 mins. NEVER share this OTP with anyone including bank staff."
    res = analyze_rules(msg, channel="sms")
    ids = {t.id for t in res.tactics}
    assert "credential_request" not in ids
    assert len(res.tactics) == 0
    assert res.legit_warning_detected is True


def test_delivery_otp_and_bank_alert_do_not_trigger_false_alarms():
    delivery = "Your Swiggy delivery OTP is 4192. Share this code only with the delivery partner at your doorstep upon receiving your order."
    bank_alert = "Axis Bank: Acct XX4521 debited with INR 849.00 on 04-Dec-26 at BigBasket. Avl Bal INR 24,150.40. Call 18604195555 if not done by you."
    assert len(analyze_rules(delivery, channel="sms").tactics) == 0
    assert len(analyze_rules(bank_alert, channel="sms").tactics) == 0


def test_digital_arrest_and_remote_app_tactics_detected():
    msg = (
        "This is Inspector Verma from Mumbai Cyber Crime. You are under digital arrest. "
        "Stay on this Skype video call and do not inform anyone. "
        "Install AnyDesk and transfer Rs 50,000 to RBI verification account."
    )
    res = analyze_rules(msg, channel="phone_call")
    ids = {t.id for t in res.tactics}
    assert {
        "authority_impersonation",
        "fear_threat_arrest",
        "stay_on_line",
        "secrecy_isolation",
        "install_remote_app",
        "unusual_payment",
    }.issubset(ids)
    for t in res.tactics:
        assert t.matched_phrase in msg


def test_identity_channel_mismatch_and_family_emergency():
    msg = "Papa my phone broke and I am calling from a friend's number. I am in hospital after a minor accident and need Rs 18,000 urgently."
    res = analyze_rules(msg, channel="whatsapp", sender="Unknown number")
    ids = {t.id for t in res.tactics}
    assert "emotional_family_emergency" in ids
