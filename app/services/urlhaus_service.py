"""URLhaus Threat Intelligence service for PAUSE.

Queries https://urlhaus-api.abuse.ch/v1/url/ using the backend Auth-Key header
and form-encoded URL data, with thread-safe in-memory TTL caching.

Security guarantees:
- Auth-Key is read exclusively on the backend and is never logged or returned.
- Never opens suspicious links or downloads malware payloads.
- Treats API responses as untrusted data.
- Never reports an unfound or failed lookup as "safe".
"""

from __future__ import annotations

import threading
import time
from typing import Any

import httpx

from app.config import get_settings
from app.schemas import URLIntelligenceItem, URLPayloadSummary
from app.url_extractor import ExtractedURL

URLHAUS_URL_ENDPOINT = "https://urlhaus-api.abuse.ch/v1/url/"


class _TTLCache:
    """Thread-safe in-memory TTL cache for URLhaus lookup results."""

    def __init__(self, max_entries: int = 512) -> None:
        self._max_entries = max_entries
        self._store: dict[str, tuple[float, URLIntelligenceItem]] = {}
        self._lock = threading.Lock()

    def get(self, key: str) -> URLIntelligenceItem | None:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            expires_at, item = entry
            if now >= expires_at:
                self._store.pop(key, None)
                return None
            return item.model_copy(deep=True)

    def set(self, key: str, item: URLIntelligenceItem, ttl_seconds: int) -> None:
        if ttl_seconds <= 0:
            return
        expires_at = time.monotonic() + ttl_seconds
        with self._lock:
            if len(self._store) >= self._max_entries:
                # Evict oldest entry
                oldest_key = min(self._store, key=lambda k: self._store[k][0])
                self._store.pop(oldest_key, None)
            self._store[key] = (expires_at, item.model_copy(deep=True))

    def clear(self) -> None:
        with self._lock:
            self._store.clear()


urlhaus_cache = _TTLCache()


def _parse_urlhaus_response(
    extracted: ExtractedURL,
    data: Any,
) -> URLIntelligenceItem:
    if not isinstance(data, dict):
        return URLIntelligenceItem(
            url=extracted.url,
            hostname=extracted.hostname,
            match_status="unavailable",
            is_shortener=extracted.is_shortener,
            message="URLhaus lookup unavailable; treat unverified links with caution.",
        )

    query_status = str(data.get("query_status", "")).strip().lower()

    if query_status == "ok":
        raw_tags = data.get("tags")
        tags = (
            [str(t).strip() for t in raw_tags if isinstance(t, str) and t.strip()][:12]
            if isinstance(raw_tags, list)
            else []
        )

        raw_bl = data.get("blacklists")
        blacklists: dict[str, str] = {}
        if isinstance(raw_bl, dict):
            for k, v in raw_bl.items():
                if isinstance(k, str) and isinstance(v, str):
                    blacklists[k[:64]] = v[:64]

        raw_payloads = data.get("payloads")
        payloads: list[URLPayloadSummary] = []
        if isinstance(raw_payloads, list):
            for p in raw_payloads[:5]:
                if isinstance(p, dict):
                    payloads.append(
                        URLPayloadSummary(
                            filename=str(p["filename"])[:160] if p.get("filename") else None,
                            file_type=str(p["file_type"])[:80] if p.get("file_type") else None,
                            signature=str(p["signature"])[:120] if p.get("signature") else None,
                        )
                    )

        host = str(data.get("host") or extracted.hostname).strip() or extracted.hostname
        return URLIntelligenceItem(
            url=extracted.url,
            hostname=host,
            match_status="match_found",
            threat_type=str(data.get("threat"))[:120] if data.get("threat") else "malware_download",
            url_status=str(data.get("url_status"))[:64] if data.get("url_status") else None,
            date_added=str(data.get("date_added"))[:64] if data.get("date_added") else None,
            tags=tags,
            blacklists=blacklists,
            payloads=payloads,
            urlhaus_id=str(data.get("id"))[:64] if data.get("id") else None,
            is_shortener=extracted.is_shortener,
            message="Known malware-distribution URL detected.",
        )

    if query_status == "no_results":
        return URLIntelligenceItem(
            url=extracted.url,
            hostname=extracted.hostname,
            match_status="not_found",
            is_shortener=extracted.is_shortener,
            message="URL not found in URLhaus database.",
        )

    if query_status == "invalid_url":
        return URLIntelligenceItem(
            url=extracted.url,
            hostname=extracted.hostname,
            match_status="invalid_url",
            is_shortener=extracted.is_shortener,
            message="URL format could not be checked by URLhaus.",
        )

    return URLIntelligenceItem(
        url=extracted.url,
        hostname=extracted.hostname,
        match_status="unavailable",
        is_shortener=extracted.is_shortener,
        message="URLhaus lookup unavailable; treat unverified links with caution.",
    )


def lookup_url_in_urlhaus(
    extracted: ExtractedURL,
    auth_key: str | None = None,
    timeout_seconds: float | None = None,
    cache_ttl_seconds: int | None = None,
    client: httpx.Client | None = None,
) -> URLIntelligenceItem:
    """Look up a single extracted URL against URLhaus with TTL caching and safe fallbacks."""
    settings = get_settings()
    key = (auth_key if auth_key is not None else settings.urlhaus_auth_key).strip()
    timeout = timeout_seconds if timeout_seconds is not None else settings.urlhaus_timeout_seconds
    ttl = cache_ttl_seconds if cache_ttl_seconds is not None else settings.urlhaus_cache_ttl_seconds

    if not key:
        return URLIntelligenceItem(
            url=extracted.url,
            hostname=extracted.hostname,
            match_status="unavailable",
            is_shortener=extracted.is_shortener,
            message="URLhaus lookup unavailable (API key not configured).",
        )

    cache_key = extracted.url
    cached = urlhaus_cache.get(cache_key)
    if cached is not None:
        return cached

    try:
        if client is not None:
            resp = client.post(
                URLHAUS_URL_ENDPOINT,
                headers={"Auth-Key": key},
                data={"url": extracted.url},
                timeout=timeout,
            )
        else:
            with httpx.Client(timeout=timeout) as http_client:
                resp = http_client.post(
                    URLHAUS_URL_ENDPOINT,
                    headers={"Auth-Key": key},
                    data={"url": extracted.url},
                )

        if resp.status_code in {401, 403}:
            return URLIntelligenceItem(
                url=extracted.url,
                hostname=extracted.hostname,
                match_status="unavailable",
                is_shortener=extracted.is_shortener,
                message="URLhaus authentication failed; treat unverified links with caution.",
            )
        if resp.status_code == 429:
            return URLIntelligenceItem(
                url=extracted.url,
                hostname=extracted.hostname,
                match_status="unavailable",
                is_shortener=extracted.is_shortener,
                message="URLhaus rate limit reached; treat unverified links with caution.",
            )
        if resp.status_code < 200 or resp.status_code >= 300:
            return URLIntelligenceItem(
                url=extracted.url,
                hostname=extracted.hostname,
                match_status="unavailable",
                is_shortener=extracted.is_shortener,
                message="URLhaus lookup unavailable; treat unverified links with caution.",
            )

        data = resp.json()
        item = _parse_urlhaus_response(extracted, data)
        if item.match_status in {"match_found", "not_found", "invalid_url"}:
            urlhaus_cache.set(cache_key, item, ttl_seconds=ttl)
        return item
    except httpx.TimeoutException:
        return URLIntelligenceItem(
            url=extracted.url,
            hostname=extracted.hostname,
            match_status="unavailable",
            is_shortener=extracted.is_shortener,
            message="URLhaus lookup timed out; treat unverified links with caution.",
        )
    except Exception:
        # Never expose Auth-Key or raw exception internals
        return URLIntelligenceItem(
            url=extracted.url,
            hostname=extracted.hostname,
            match_status="unavailable",
            is_shortener=extracted.is_shortener,
            message="URLhaus lookup unavailable; treat unverified links with caution.",
        )


def check_urls_with_urlhaus(
    urls: list[ExtractedURL],
    auth_key: str | None = None,
    timeout_seconds: float | None = None,
    cache_ttl_seconds: int | None = None,
    max_urls: int | None = None,
    client: httpx.Client | None = None,
) -> list[URLIntelligenceItem]:
    """Check a list of extracted URLs against URLhaus, deduplicating and respecting max_urls."""
    if not urls:
        return []
    settings = get_settings()
    limit = max_urls if max_urls is not None else settings.urlhaus_max_urls
    results: list[URLIntelligenceItem] = []
    for extracted in urls[:limit]:
        results.append(
            lookup_url_in_urlhaus(
                extracted,
                auth_key=auth_key,
                timeout_seconds=timeout_seconds,
                cache_ttl_seconds=cache_ttl_seconds,
                client=client,
            )
        )
    return results
