"""Offline mocked unit and integration tests for URL extraction and URLhaus threat intelligence."""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import httpx
from fastapi.testclient import TestClient

from app.analyzer import analyze_message
from app.main import app
from app.schemas import AnalyzeRequest, URLIntelligenceItem
from app.security import rate_limiter
from app.services.urlhaus_service import check_urls_with_urlhaus, lookup_url_in_urlhaus, urlhaus_cache
from app.url_extractor import extract_urls

client = TestClient(app)


def _mock_http_client(status_code: int = 200, json_data: dict | None = None, side_effect=None):
    mock_client = MagicMock(spec=httpx.Client)
    if side_effect is not None:
        mock_client.post.side_effect = side_effect
    else:
        resp = MagicMock()
        resp.status_code = status_code
        resp.json.return_value = json_data or {}
        mock_client.post.return_value = resp
    return mock_client


def test_url_extractor_handles_html_anchors_punctuation_shorteners_duplicates_and_idn():
    html_msg = (
        'Please review <a href="http://malware-drop.example/payload.exe">Official Invoice</a> '
        'or visit (https://bit.ly/3fakeLink!). Duplicate: http://malware-drop.example/payload.exe. '
        'IDN: https://bücher.example/test, malformed: http://bad host/x, mailto:a@b.com.'
    )
    urls = extract_urls(html_msg)
    extracted_strs = [u.url for u in urls]
    assert "http://malware-drop.example/payload.exe" in extracted_strs
    assert "https://bit.ly/3fakeLink" in extracted_strs
    assert "https://bücher.example/test" in extracted_strs
    # Duplicates removed
    assert extracted_strs.count("http://malware-drop.example/payload.exe") == 1
    # Shortener flagged
    bitly = next(u for u in urls if u.hostname == "bit.ly")
    assert bitly.is_shortener is True
    # IDN punycode hostname parsed cleanly
    idn = next(u for u in urls if "bücher" in u.url)
    assert idn.hostname == "xn--bcher-kva.example"


def test_urlhaus_known_match_parses_all_fields():
    urlhaus_cache.clear()
    extracted = extract_urls("Download update: http://evil-drop.example/bin.exe")[0]
    mock_client = _mock_http_client(
        status_code=200,
        json_data={
            "query_status": "ok",
            "id": "123456",
            "url": "http://evil-drop.example/bin.exe",
            "url_status": "online",
            "host": "evil-drop.example",
            "date_added": "2026-12-01 10:00:00 UTC",
            "threat": "malware_download",
            "tags": ["exe", "trojan"],
            "blacklists": {"spamhaus_dbl": "listed", "surbl": "not listed"},
            "payloads": [{"filename": "bin.exe", "file_type": "exe", "signature": "AgentTesla"}],
        },
    )

    res = lookup_url_in_urlhaus(extracted, auth_key="secret_test_key", client=mock_client)
    assert res.match_status == "match_found"
    assert res.urlhaus_id == "123456"
    assert res.threat_type == "malware_download"
    assert res.url_status == "online"
    assert res.tags == ["exe", "trojan"]
    assert res.blacklists["spamhaus_dbl"] == "listed"
    assert res.payloads[0].signature == "AgentTesla"
    assert res.source == "URLhaus"
    assert "Known malware-distribution URL detected." in res.message

    # Verify Auth-Key sent in header and URL sent as form data
    call_kwargs = mock_client.post.call_args.kwargs
    assert call_kwargs["headers"]["Auth-Key"] == "secret_test_key"
    assert call_kwargs["data"] == {"url": "http://evil-drop.example/bin.exe"}


def test_urlhaus_not_found_never_claims_safe():
    urlhaus_cache.clear()
    extracted = extract_urls("Visit https://unknown-site.example/login")[0]
    mock_client = _mock_http_client(status_code=200, json_data={"query_status": "no_results"})

    res = lookup_url_in_urlhaus(extracted, auth_key="secret_test_key", client=mock_client)
    assert res.match_status == "not_found"
    assert res.message == "URL not found in URLhaus database."
    assert "safe" not in res.message.lower()


def test_urlhaus_invalid_url_timeout_auth_failure_and_missing_key():
    urlhaus_cache.clear()
    extracted = extract_urls("Check https://weird.example/a")[0]

    # Invalid URL status from API
    c_invalid = _mock_http_client(status_code=200, json_data={"query_status": "invalid_url"})
    r_inv = lookup_url_in_urlhaus(extracted, auth_key="k1", client=c_invalid)
    assert r_inv.match_status == "invalid_url"

    urlhaus_cache.clear()
    # Timeout
    c_timeout = _mock_http_client(side_effect=httpx.ReadTimeout("timed out"))
    r_to = lookup_url_in_urlhaus(extracted, auth_key="k1", client=c_timeout)
    assert r_to.match_status == "unavailable"
    assert "timed out" in r_to.message.lower()

    # Auth failure (401) must never leak Auth-Key
    c_auth = _mock_http_client(status_code=401)
    r_auth = lookup_url_in_urlhaus(extracted, auth_key="SUPER_SECRET_KEY_123", client=c_auth)
    assert r_auth.match_status == "unavailable"
    assert "SUPER_SECRET_KEY_123" not in r_auth.message

    # Missing API key
    r_missing = lookup_url_in_urlhaus(extracted, auth_key="")
    assert r_missing.match_status == "unavailable"
    assert "not configured" in r_missing.message.lower()


def test_urlhaus_multiple_and_duplicate_urls_use_cache():
    urlhaus_cache.clear()
    urls = extract_urls(
        "Link 1: https://one.example/a Link 2: https://two.example/b Repeat: https://one.example/a"
    )
    assert len(urls) == 2

    mock_client = _mock_http_client(status_code=200, json_data={"query_status": "no_results"})
    first_run = check_urls_with_urlhaus(urls, auth_key="k1", client=mock_client)
    second_run = check_urls_with_urlhaus(urls, auth_key="k1", client=mock_client)

    assert len(first_run) == 2
    assert len(second_run) == 2
    # Only 2 HTTP calls total (second run served completely from TTL cache!)
    assert mock_client.post.call_count == 2


def test_empty_or_no_url_message_makes_zero_urlhaus_calls():
    urlhaus_cache.clear()
    assert extract_urls("") == []
    assert extract_urls("Hey Maa, reached home safely!") == []
    assert check_urls_with_urlhaus([], auth_key="k1") == []


def test_api_analyze_integrates_urlhaus_match_and_elevates_verdict():
    rate_limiter.reset()
    fake_intel = [
        URLIntelligenceItem(
            url="http://evil-drop.example/invoice.exe",
            hostname="evil-drop.example",
            match_status="match_found",
            threat_type="malware_download",
            url_status="online",
            date_added="2026-12-01 10:00:00 UTC",
            tags=["exe"],
            message="Known malware-distribution URL detected.",
        )
    ]

    with patch("app.analyzer.check_urls_with_urlhaus", return_value=fake_intel):
        resp = client.post(
            "/api/analyze",
            json={
                "text": "Hi, please see the file here: http://evil-drop.example/invoice.exe",
                "channel": "whatsapp",
                "allow_url_reputation": True,
            },
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["verdict"] == "likely_scam"
    assert data["confidence"] == "high"
    assert "urlhaus" in data["analysis_mode"]
    assert len(data["url_intelligence"]) == 1
    assert data["url_intelligence"][0]["match_status"] == "match_found"
    assert data["url_intelligence"][0]["source"] == "URLhaus"
    assert any(t["id"] == "malware_url_urlhaus" for t in data["tactics"])
    # Ensure configured Auth-Key is never exposed anywhere in response JSON
    from app.config import get_settings

    configured_key = get_settings().urlhaus_auth_key
    if configured_key:
        assert configured_key not in resp.text
    assert "Auth-Key" not in resp.text
