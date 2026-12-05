"""Shared text and URL helpers for PAUSE."""

from __future__ import annotations

import re
from urllib.parse import quote

URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
DIGIT_RE = re.compile(r"\d+")
NON_ALNUM_RE = re.compile(r"[^a-z\s]+")
SPACE_RE = re.compile(r"\s+")
CONVERSATION_TURN_RE = re.compile(
    r"(?:^|\n|\s)(?:caller|receiver|person\s*[ab]|scammer|victim|agent|officer|customer)\s*:",
    re.IGNORECASE,
)


def normalize_text(text: str) -> str:
    """Normalize text for deduplication and matching."""
    t = str(text).lower().strip()
    t = URL_RE.sub(" <url> ", t)
    t = DIGIT_RE.sub(" <num> ", t)
    t = NON_ALNUM_RE.sub(" ", t)
    t = SPACE_RE.sub(" ", t).strip()
    return t


def is_exact_substring(phrase: str, source_text: str) -> bool:
    """Verify phrase appears verbatim inside source_text."""
    if not phrase or not source_text:
        return False
    return phrase in source_text


def filter_exact_substrings(phrases: list[str], source_text: str) -> list[str]:
    """Return deduplicated phrases that are exact substrings of source_text."""
    seen: set[str] = set()
    valid: list[str] = []
    for p in phrases:
        cleaned = p.strip()
        if cleaned and cleaned not in seen and is_exact_substring(cleaned, source_text):
            seen.add(cleaned)
            valid.append(cleaned)
    return valid


def build_whatsapp_link(message: str) -> str:
    """Build a safe https://wa.me/?text=... URL."""
    encoded = quote(message.strip(), safe="")
    return f"https://wa.me/?text={encoded}"


def is_conversation_format(text: str) -> bool:
    """Detect whether the input looks like a multi-turn dialogue transcript."""
    matches = CONVERSATION_TURN_RE.findall(text)
    return len(matches) >= 2
