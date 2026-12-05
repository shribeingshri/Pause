"""Tests for ML ModelRegistry loading, prediction, and missing-model fallback."""

from __future__ import annotations

from pathlib import Path

from app.ml import ModelRegistry


def test_model_registry_loads_trained_artifacts():
    reg = ModelRegistry()
    status = reg.loaded_status
    assert status["sms_classifier"] is True
    assert status["sms_category_classifier"] is True
    assert status["conversation_classifier"] is True
    assert status["call_classifier"] is True

    sig = reg.predict(
        "URGENT: Your SBI KYC has expired. Share your OTP immediately to avoid block.",
        channel="sms",
    )
    assert sig.predicted_class == "scam"
    assert 0.5 <= sig.score <= 1.0


def test_model_registry_routes_conversation_and_call():
    reg = ModelRegistry()
    conv_sig = reg.predict(
        "caller: Hello this is Officer Johnson. Purchase a gift card of $500.\nreceiver: Why gift card?",
        channel="phone_call",
    )
    assert conv_sig.model_name == "conversation_classifier"
    assert conv_sig.predicted_class == "scam"

    call_sig = reg.predict(
        "Hello sir main Delhi Police cyber cell se bol raha hoon, call mat kaatna, turant verification fee bhejo.",
        channel="phone_call",
    )
    assert "call_classifier" in call_sig.model_name
    assert call_sig.predicted_class == "scam"


def test_missing_model_directory_falls_back_gracefully(tmp_path: Path):
    reg = ModelRegistry(artifacts_dir=tmp_path)
    assert all(v is False for v in reg.loaded_status.values())
    sig = reg.predict("Share your OTP immediately.", channel="whatsapp")
    assert sig.predicted_class == "unavailable"
    assert sig.reliable is False
    assert sig.score == 0.0
