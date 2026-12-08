"""Security middleware: rate limiting, external API budgets, body-size limits, and security headers."""

from __future__ import annotations

import sqlite3
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-IP sliding window rate limiter (with optional SQLite persistence)."""

    def __init__(
        self,
        max_requests: int = 60,
        window_seconds: int = 60,
        backend: str = "memory",
        db_path: Path | None = None,
    ) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.backend = backend
        self.db_path = db_path
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        if self.backend == "sqlite" and self.db_path is not None:
            self._init_sqlite()

    def _init_sqlite(self) -> None:
        assert self.db_path is not None
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                "CREATE TABLE IF NOT EXISTS rate_hits (ip TEXT NOT NULL, ts REAL NOT NULL)"
            )
            conn.execute("CREATE INDEX IF NOT EXISTS idx_rate_hits_ip_ts ON rate_hits(ip, ts)")
            conn.commit()

    def allow(self, key: str) -> bool:
        now = time.time() if self.backend == "sqlite" else time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            if self.backend == "sqlite" and self.db_path is not None:
                with sqlite3.connect(self.db_path) as conn:
                    conn.execute("DELETE FROM rate_hits WHERE ts < ?", (cutoff,))
                    row = conn.execute(
                        "SELECT COUNT(*) FROM rate_hits WHERE ip = ? AND ts >= ?",
                        (key, cutoff),
                    ).fetchone()
                    count = int(row[0]) if row else 0
                    if count >= self.max_requests:
                        return False
                    conn.execute("INSERT INTO rate_hits (ip, ts) VALUES (?, ?)", (key, now))
                    conn.commit()
                    return True

            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                return False
            q.append(now)
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()
            if self.backend == "sqlite" and self.db_path is not None and self.db_path.exists():
                with sqlite3.connect(self.db_path) as conn:
                    conn.execute("DELETE FROM rate_hits")
                    conn.commit()


class DailyAPIBudget:
    """Thread-safe daily quota guard for external API calls (Gemini, URLhaus)."""

    def __init__(self, limits: dict[str, int] | None = None) -> None:
        self._limits: dict[str, int] = limits or {}
        self._counts: dict[tuple[str, str], int] = defaultdict(int)
        self._lock = threading.Lock()

    def consume(self, provider: str, limit: int | None = None) -> bool:
        cap = limit if limit is not None else self._limits.get(provider, 200)
        if cap <= 0:
            return False
        day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        key = (day, provider)
        with self._lock:
            if self._counts[key] >= cap:
                return False
            self._counts[key] += 1
            return True

    def usage(self, provider: str) -> int:
        day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        with self._lock:
            return self._counts.get((day, provider), 0)

    def reset(self) -> None:
        with self._lock:
            self._counts.clear()


_settings = get_settings()
rate_limiter = SlidingWindowRateLimiter(
    max_requests=_settings.rate_limit_per_minute,
    window_seconds=60,
    backend=_settings.rate_limit_backend,
    db_path=_settings.rate_limit_db_path,
)
external_api_budget = DailyAPIBudget(
    limits={
        "gemini": _settings.gemini_daily_budget,
        "urlhaus": _settings.urlhaus_daily_budget,
    }
)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Enforce body-size limits, per-IP rate limiting, and defensive HTTP security headers."""

    async def dispatch(self, request: Request, call_next):
        settings = get_settings()
        if request.method == "POST" and request.url.path.startswith("/api/"):
            content_length = request.headers.get("content-length")
            if content_length:
                try:
                    if int(content_length) > settings.max_request_bytes:
                        return JSONResponse(
                            status_code=413,
                            content={"detail": f"Request body too large (max {settings.max_request_bytes} bytes)."},
                        )
                except ValueError:
                    return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length header."})

            client_ip = request.client.host if request.client else "unknown"
            if not rate_limiter.allow(client_ip):
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many requests. Please pause and try again in a minute."},
                )

        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; "
            "connect-src 'self'; "
            "frame-ancestors 'none'; "
            "base-uri 'self'"
        )
        return response
