"""Dedicated URL extraction module for emails, WhatsApp, SMS, and HTML content.

Never visits links or downloads content.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from html.parser import HTMLParser
from urllib.parse import urlsplit

RAW_URL_RE = re.compile(
    r"(?:https?://[^\s<>\"'{}|\\^`\[\]]+|(?<![/@\w])www\.[^\s<>\"'{}|\\^`\[\]]+)",
    re.IGNORECASE,
)

TRAILING_PUNCT = ".,;:!?\"'<>]}*"

URL_SHORTENER_HOSTS = frozenset(
    {
        "bit.ly",
        "tinyurl.com",
        "t.co",
        "goo.gl",
        "rb.gy",
        "is.gd",
        "cutt.ly",
        "ow.ly",
        "shorturl.at",
        "rebrand.ly",
        "tiny.cc",
        "buff.ly",
        "s.id",
        "v.gd",
    }
)


@dataclass(frozen=True)
class ExtractedURL:
    url: str
    raw_match: str
    hostname: str
    is_shortener: bool


class _AnchorHrefParser(HTMLParser):
    """Safely extract href attributes from HTML <a> tags without executing anything."""

    def __init__(self) -> None:
        super().__init__()
        self.hrefs: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() != "a":
            return
        for k, v in attrs:
            if k.lower() == "href" and v:
                self.hrefs.append(v.strip())


def _strip_wrapping_punctuation(candidate: str) -> str:
    s = candidate.strip()
    while s and s[0] in "<([{\"'":
        s = s[1:]
    changed = True
    while changed and s:
        changed = False
        while s and s[-1] in TRAILING_PUNCT:
            s = s[:-1]
            changed = True
        while s.endswith(")") and s.count(")") > s.count("("):
            s = s[:-1]
            changed = True
    return s


def _normalize_for_lookup(raw_candidate: str, max_url_length: int = 2048) -> ExtractedURL | None:
    cleaned = _strip_wrapping_punctuation(raw_candidate)
    if not cleaned or len(cleaned) > max_url_length:
        return None

    lookup_url = cleaned
    if lookup_url.lower().startswith("www."):
        lookup_url = f"http://{lookup_url}"

    try:
        parts = urlsplit(lookup_url)
    except ValueError:
        return None

    scheme = parts.scheme.lower()
    if scheme not in {"http", "https"}:
        return None

    raw_host = parts.hostname
    if not raw_host:
        return None

    # Validate IDN / internationalized domain names cleanly
    try:
        ascii_host = raw_host.encode("idna").decode("ascii").lower().strip(".")
    except UnicodeError:
        return None

    if not ascii_host or "." not in ascii_host or " " in ascii_host:
        return None

    is_shortener = ascii_host in URL_SHORTENER_HOSTS or ascii_host.removeprefix("www.") in URL_SHORTENER_HOSTS
    return ExtractedURL(
        url=lookup_url,
        raw_match=cleaned,
        hostname=ascii_host,
        is_shortener=is_shortener,
    )


def extract_urls(text: str, max_urls: int = 10, max_url_length: int = 2048) -> list[ExtractedURL]:
    """Extract deduplicated HTTP/HTTPS URLs from plain text and HTML anchor hrefs.

    Preserves the actual lookup URL without visiting or modifying its path/query.
    """
    if not text or not isinstance(text, str):
        return []

    raw_candidates: list[str] = []

    # 1. Extract actual <a href="..."> destinations first if HTML is present
    if "<a" in text.lower() and "href" in text.lower():
        parser = _AnchorHrefParser()
        try:
            parser.feed(text)
            raw_candidates.extend(parser.hrefs)
        except Exception:
            pass

    # 2. Extract plain-text HTTP/HTTPS and www. URLs
    for m in RAW_URL_RE.finditer(text):
        raw_candidates.append(m.group(0))

    results: list[ExtractedURL] = []
    seen_keys: set[str] = set()

    for cand in raw_candidates:
        parsed = _normalize_for_lookup(cand, max_url_length=max_url_length)
        if parsed is None:
            continue
        # Deduplicate using case-insensitive scheme+host + exact path/query
        sp = urlsplit(parsed.url)
        dedup_key = f"{sp.scheme.lower()}://{parsed.hostname}:{sp.port or ''}{sp.path}?{sp.query}"
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)
        results.append(parsed)
        if len(results) >= max_urls:
            break

    return results
