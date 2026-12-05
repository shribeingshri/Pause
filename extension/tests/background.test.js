"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const bg = require("../background.js");

test("validateApiUrl accepts valid HTTP/HTTPS and rejects embedded credentials or bad schemes", () => {
  assert.equal(bg.validateApiUrl("http://localhost:8000/").url, "http://localhost:8000");
  assert.equal(bg.buildOriginPattern("http://localhost:8000/").originPattern, "http://localhost/*");
  assert.equal(bg.validateApiUrl("https://pause.example.com/api/").originPattern, "https://pause.example.com/*");
  assert.equal(bg.validateApiUrl("ftp://example.com").valid, false);
  assert.equal(bg.validateApiUrl("https://user:pass@example.com").valid, false);
  assert.equal(bg.validateApiUrl("not-a-url").valid, false);
});

test("buildAnalyzePayload minimizes WhatsApp payload and strips control chars", () => {
  const wa = bg.buildAnalyzePayload({
    text: "Hello\u0000 world",
    channel: "whatsapp",
    sender: "+91-9999999999",
  });
  assert.deepEqual(wa, { text: "Hello world", channel: "whatsapp" });
  assert.equal("sender" in wa, false);

  const gm = bg.buildAnalyzePayload({
    text: "Subject: Test\n\nBody",
    channel: "gmail",
    sender: "scammer@example.com",
  });
  assert.deepEqual(gm, {
    text: "Subject: Test\n\nBody",
    channel: "gmail",
    sender: "scammer@example.com",
  });

  assert.equal(bg.buildAnalyzePayload({ text: "   \u0007  ", channel: "whatsapp" }), null);
});

test("performAnalyze calls /api/analyze and stores only verdict (never raw text) in session storage", async () => {
  const savedSessions = [];
  const fakeSession = {
    set: async (obj) => {
      savedSessions.push(obj);
    },
  };
  let fetchedUrl = null;
  let fetchedBody = null;
  const fakeFetch = async (url, opts) => {
    fetchedUrl = url;
    fetchedBody = JSON.parse(opts.body);
    return {
      ok: true,
      json: async () => ({
        verdict: "likely_scam",
        headline: "This may be a scam",
        tactics: [],
        safe_action: { headline: "Stop", steps: ["Do not reply"] },
      }),
    };
  };

  const res = await bg.performAnalyze(
    { text: "Share your OTP now", channel: "whatsapp", sender: "IgnoreMe" },
    {
      fetchFn: fakeFetch,
      settings: { backendUrl: "http://localhost:8000" },
      permissionsApi: { contains: async () => true },
      sessionStorage: fakeSession,
    }
  );

  assert.equal(res.ok, true);
  assert.equal(fetchedUrl, "http://localhost:8000/api/analyze");
  assert.deepEqual(fetchedBody, { text: "Share your OTP now", channel: "whatsapp" });
  assert.equal(savedSessions.length, 1);
  assert.equal(savedSessions[0].pauseLatestVerdict.status, "done");
  assert.equal("text" in savedSessions[0].pauseLatestVerdict, false);
});

test("performAnalyze handles permission_required, malformed JSON, and timeouts safely", async () => {
  const denied = await bg.performAnalyze(
    { text: "Test", channel: "gmail" },
    {
      settings: { backendUrl: "https://remote.example.com" },
      permissionsApi: { contains: async () => false },
    }
  );
  assert.equal(denied.ok, false);
  assert.equal(denied.errorCode, "permission_required");

  const badJson = await bg.performAnalyze(
    { text: "Test", channel: "gmail" },
    {
      fetchFn: async () => ({
        ok: true,
        json: async () => {
          throw new SyntaxError("Unexpected token");
        },
      }),
      settings: { backendUrl: "http://localhost:8000" },
      permissionsApi: { contains: async () => true },
    }
  );
  assert.equal(badJson.ok, false);
  assert.equal(badJson.errorCode, "bad_json");

  const timedOut = await bg.performAnalyze(
    { text: "Test", channel: "gmail" },
    {
      fetchFn: (_url, opts) =>
        new Promise((_resolve, reject) => {
          opts.signal.addEventListener("abort", () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          });
        }),
      settings: { backendUrl: "http://localhost:8000" },
      permissionsApi: { contains: async () => true },
      timeoutMs: 15,
    }
  );
  assert.equal(timedOut.ok, false);
  assert.equal(timedOut.errorCode, "timeout");
});

test("performHealthCheck verifies /healthz and handles offline / permission states", async () => {
  const ok = await bg.performHealthCheck("http://localhost:8000", {
    fetchFn: async () => ({ ok: true, json: async () => ({ status: "ok" }) }),
    permissionsApi: { contains: async () => true },
  });
  assert.equal(ok.status, "connected");

  const offline = await bg.performHealthCheck("http://localhost:8000", {
    fetchFn: async () => {
      throw new Error("ECONNREFUSED");
    },
    permissionsApi: { contains: async () => true },
  });
  assert.equal(offline.status, "server_unreachable");

  const bad = await bg.performHealthCheck("ftp://localhost:8000", {});
  assert.equal(bad.status, "invalid_url");
});
