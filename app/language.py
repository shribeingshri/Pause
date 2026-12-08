"""Language & script detection plus zero-width obfuscation normalization for PAUSE."""

from __future__ import annotations

import re
from dataclasses import dataclass

ZERO_WIDTH_RE = re.compile(r"[\u200b\u200c\u200d\u2060\ufeff]")

# Unicode script ranges for supported Indian scripts
SCRIPT_RANGES: tuple[tuple[str, str, int, int], ...] = (
    ("devanagari", "hi", 0x0900, 0x097F),
    ("bengali", "bn", 0x0980, 0x09FF),
    ("tamil", "ta", 0x0B80, 0x0BFF),
    ("telugu", "te", 0x0C00, 0x0C7F),
)

MARATHI_MARKERS = frozenset({"तुमचे", "बँक", "खाते", "लगेच", "करा", "पोहोचलो", "आहे", "नाही", "होईल", "मी"})
HINGLISH_MARKERS = frozenset(
    {
        "hai", "hain", "ho", "hoon", "karo", "kijiye", "aapka", "aapke", "apna",
        "apni", "abhi", "turant", "bhejo", "batao", "mat", "nahi", "kya", "mein",
        "main", "se", "ko", "ka", "ki", "warna", "jayega", "gaya", "raha", "rahi",
        "kal", "subah", "baje",
    }
)

# Languages with evaluated model + rule support vs experimental scripts
EVALUATED_LANGUAGES = frozenset({"en", "hi-Latn"})
EXPERIMENTAL_LANGUAGES = frozenset({"hi", "ta", "te", "bn", "mr"})


@dataclass(frozen=True)
class LanguageInfo:
    code: str
    script: str
    supported_tier: str  # "evaluated" | "experimental"


def strip_zero_width(text: str) -> str:
    """Remove zero-width obfuscation characters without altering normal text."""
    return ZERO_WIDTH_RE.sub("", text)


def detect_language(text: str) -> LanguageInfo:
    """Detect primary script/language family using deterministic Unicode & token heuristics."""
    cleaned = strip_zero_width(text or "")
    counts: dict[str, int] = {}
    for ch in cleaned:
        cp = ord(ch)
        for script_name, lang_code, lo, hi in SCRIPT_RANGES:
            if lo <= cp <= hi:
                counts[lang_code] = counts.get(lang_code, 0) + 1
                break

    if counts:
        top_lang = max(counts, key=lambda k: counts[k])
        if top_lang == "hi":
            tokens = set(cleaned.split())
            if tokens & MARATHI_MARKERS:
                return LanguageInfo(code="mr", script="devanagari", supported_tier="experimental")
            return LanguageInfo(code="hi", script="devanagari", supported_tier="experimental")
        script_map = {"bn": "bengali", "ta": "tamil", "te": "telugu"}
        return LanguageInfo(code=top_lang, script=script_map.get(top_lang, top_lang), supported_tier="experimental")

    tokens = set(re.findall(r"[a-z]+", cleaned.lower()))
    if len(tokens & HINGLISH_MARKERS) >= 2:
        return LanguageInfo(code="hi-Latn", script="latin", supported_tier="evaluated")

    return LanguageInfo(code="en", script="latin", supported_tier="evaluated")
