"""Layer B: ML inference wrapper loading Joblib models once at startup."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import joblib

from app.config import get_settings
from app.schemas import ChannelType, MLSignal
from app.utils import is_conversation_format


class ModelRegistry:
    """Loads and serves trained scikit-learn pipelines safely."""

    def __init__(self, artifacts_dir: Path | None = None) -> None:
        self.artifacts_dir = artifacts_dir or get_settings().artifacts_dir
        self.models: dict[str, Any] = {}
        self.load_models()

    def load_models(self) -> None:
        model_files = {
            "sms_classifier": "sms_classifier.joblib",
            "sms_category_classifier": "sms_category_classifier.joblib",
            "conversation_classifier": "conversation_classifier.joblib",
            "call_classifier": "call_classifier.joblib",
        }
        for key, filename in model_files.items():
            path = self.artifacts_dir / filename
            if path.exists():
                try:
                    self.models[key] = joblib.load(path)
                except Exception:
                    # Graceful fallback if an artifact is unreadable
                    continue

    @property
    def loaded_status(self) -> dict[str, bool]:
        return {
            "sms_classifier": "sms_classifier" in self.models,
            "sms_category_classifier": "sms_category_classifier" in self.models,
            "conversation_classifier": "conversation_classifier" in self.models,
            "call_classifier": "call_classifier" in self.models,
        }

    def predict(self, text: str, channel: ChannelType = "whatsapp") -> MLSignal:
        """Select the appropriate model for the input modality and return an MLSignal."""
        is_conv = is_conversation_format(text)
        chosen_name = self._choose_model_name(channel=channel, is_conv=is_conv)

        if not chosen_name or chosen_name not in self.models:
            return MLSignal(
                model_name="none",
                predicted_class="unavailable",
                predicted_category=None,
                score=0.0,
                reliable=False,
                note="Trained ML model unavailable; relying on manipulation rules engine.",
            )

        model = self.models[chosen_name]
        probs = model.predict_proba([text])[0]
        classes = list(model.classes_)
        scam_idx = classes.index(1) if 1 in classes else -1
        scam_score = float(probs[scam_idx]) if scam_idx >= 0 else 0.0

        # If phone_call is in English rather than Hinglish, blend with sms_classifier for better coverage
        if chosen_name == "call_classifier" and "sms_classifier" in self.models:
            sms_probs = self.models["sms_classifier"].predict_proba([text])[0]
            sms_classes = list(self.models["sms_classifier"].classes_)
            sms_idx = sms_classes.index(1) if 1 in sms_classes else -1
            sms_score = float(sms_probs[sms_idx]) if sms_idx >= 0 else 0.0
            # Hinglish call classifier is specialized for Romanized Hindi; if text is mostly ASCII English
            # and lacks common Hinglish markers, let sms_classifier carry primary weight.
            if not _looks_hinglish(text):
                scam_score = round(0.75 * sms_score + 0.25 * scam_score, 4)
                chosen_name = "sms_classifier+call_classifier"
            else:
                scam_score = round(0.75 * scam_score + 0.25 * sms_score, 4)
                chosen_name = "call_classifier+sms_classifier"

        predicted_class = "scam" if scam_score >= 0.5 else "legit"
        predicted_category: str | None = None
        if predicted_class == "scam" and "sms_category_classifier" in self.models:
            cat_model = self.models["sms_category_classifier"]
            cat_probs = cat_model.predict_proba([text])[0]
            best_i = int(cat_probs.argmax())
            if float(cat_probs[best_i]) >= 0.45:
                predicted_category = str(cat_model.classes_[best_i])

        # Reliability check: very short inputs (< 15 chars) or borderline scores (0.42-0.58)
        reliable = len(text.strip()) >= 15 and abs(scam_score - 0.5) >= 0.08

        return MLSignal(
            model_name=chosen_name,
            predicted_class=predicted_class,
            predicted_category=predicted_category,
            score=round(scam_score, 4),
            reliable=reliable,
            note="Uncalibrated TF-IDF + LogisticRegression score (not a calibrated probability).",
        )

    def _choose_model_name(self, channel: ChannelType, is_conv: bool) -> str | None:
        if is_conv and "conversation_classifier" in self.models:
            return "conversation_classifier"
        if channel == "phone_call" and "call_classifier" in self.models:
            return "call_classifier"
        if "sms_classifier" in self.models:
            return "sms_classifier"
        for fallback in ("conversation_classifier", "call_classifier"):
            if fallback in self.models:
                return fallback
        return None


HINGLISH_MARKERS = {
    "hai", "hain", "ho", "hoon", "karo", "kijiye", "aapka", "aapke", "apna",
    "apni", "abhi", "turant", "bhejo", "batao", "mat", "nahi", "kya", "mein",
    "main", "se", "ko", "ka", "ki", "warna", "jayega", "gaya", "raha", "rahi",
}


def _looks_hinglish(text: str) -> bool:
    tokens = set(text.lower().split())
    return len(tokens & HINGLISH_MARKERS) >= 2


_REGISTRY: ModelRegistry | None = None


def get_model_registry() -> ModelRegistry:
    global _REGISTRY
    if _REGISTRY is None:
        _REGISTRY = ModelRegistry()
    return _REGISTRY
