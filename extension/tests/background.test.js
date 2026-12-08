"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const bg = require("../background.js");

test("buildOriginPattern strips ports and rejects invalid URLs or embedded credentials", () => {
  assert.equal(bg.buildOriginPattern("http://localhost:8000/").url, "http://localhost:8000");
  assert.equal(bg.buildOriginPattern("http://localhost:8000/").originPattern, "http://localhost/*");
  assert.equal(bg.buildOriginPattern("https://my-app.onrender.com/api/").originPattern, "https://my-app.onrender.com/*");
  assert.equal(bg.buildOriginPattern("https://my-app.onrender.com:8443").originPattern, "https://my-app.onrender.com/*");
  assert.equal(bg.buildOriginPattern("ftp://example.com").valid, false);
  assert.equal(bg.buildOriginPattern("https://user:pass@example.com").valid, false);
  assert.equal(bg.buildOriginPattern("not-a-url").valid, false);
});

test("formatErrorCause distinguishes permission, unreachable server, HTTP error, and timeout", () => {
  assert.match(bg.formatErrorCause("permission_required", "http://localhost:8000"), /Allow access/);
  assert.equal(
    bg.formatErrorCause("server_unreachable", "http://localhost:8000"),
    "Pause server is not running at http://localhost:8000. Start it or change the address in Options."
  );
  assert.match(bg.formatErrorCause("http_error", "http://localhost:8000", 500), /HTTP 500/);
  assert.match(bg.formatErrorCause("timeout", "http://localhost:8000"), /too long/);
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
  assert.deepEqual(fetchedBody, {
    text: "Share your OTP now",
    channel: "whatsapp",
    allow_external_ai: false,
    allow_url_reputation: false,
  });
  assert.equal(savedSessions.length, 1);
  assert.equal(savedSessions[0].pauseLatestVerdict.status, "done");
  assert.equal("text" in savedSessions[0].pauseLatestVerdict, false);
});

test("performAnalyze retries with channel='email' if backend returns HTTP 422 for channel='gmail'", async () => {
  const channelsSent = [];
  const fakeFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    channelsSent.push(body.channel);
    if (body.channel === "gmail") {
      return { ok: false, status: 422 };
    }
    return {
      ok: true,
      json: async () => ({
        verdict: "looks_ok",
        headline: "No obvious scam signs found.",
        tactics: [],
        safe_action: { headline: "OK", steps: ["Stay alert."] },
      }),
    };
  };

  const res = await bg.performAnalyze(
    { text: "Date: 5th December 2026\nTime: 11:30 AM", channel: "gmail" },
    {
      fetchFn: fakeFetch,
      settings: { backendUrl: "http://localhost:8000" },
      permissionsApi: { contains: async () => true },
      sessionStorage: { set: async () => {} },
    }
  );

  assert.equal(res.ok, true);
  assert.deepEqual(channelsSent, ["gmail", "email"]);
  assert.equal(res.analysis.verdict, "looks_ok");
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

test("handleContextMenuSelection injects inline card via chrome.scripting and falls back cleanly on restricted pages", async () => {
  const execCalls = [];
  const fakeFetch = async () => ({
    ok: true,
    json: async () => ({
      verdict: "likely_scam",
      headline: "Scam",
      tactics: [],
      safe_action: { headline: "Stop", steps: ["Do not reply"] },
    }),
  });

  // 1. Normal webpage: injects render.js + ui.js then executes inline render function
  const injectedRes = await bg.handleContextMenuSelection(
    "Share your OTP now",
    { id: 7, url: "https://example.com/article" },
    {
      fetchFn: fakeFetch,
      settings: { backendUrl: "http://localhost:8000" },
      permissionsApi: { contains: async () => true },
      sessionStorage: { set: async () => {} },
      scriptingApi: {
        executeScript: async (opts) => {
          execCalls.push(opts);
          return [{ result: true }];
        },
      },
    }
  );
  assert.equal(injectedRes.injected, true);
  assert.equal(execCalls.length, 2);
  assert.deepEqual(execCalls[0].files, ["render.js", "ui.js"]);

  // 2. Restricted chrome:// page: skips executeScript, saves pendingPopupDisplay, falls back to badge if openPopup fails
  let badgeText = "";
  let badgeTitle = "";
  const savedSessions = [];
  const restrictedRes = await bg.handleContextMenuSelection(
    "Share your OTP now",
    { id: 8, url: "chrome://settings" },
    {
      fetchFn: fakeFetch,
      settings: { backendUrl: "http://localhost:8000" },
      permissionsApi: { contains: async () => true },
      sessionStorage: { set: async (o) => savedSessions.push(o) },
      scriptingApi: {
        executeScript: async () => {
          throw new Error("Should not inject on chrome://");
        },
      },
      actionApi: {
        openPopup: async () => {
          throw new Error("No active browser window gesture");
        },
        setBadgeText: async ({ text }) => {
          badgeText = text;
        },
        setBadgeBackgroundColor: async () => {},
        setTitle: async ({ title }) => {
          badgeTitle = title;
        },
      },
    }
  );

  assert.equal(restrictedRes.injected, false);
  assert.equal(badgeText, "!");
  assert.equal(badgeTitle, "Click the PAUSE icon to see the result");
  assert.equal(savedSessions[savedSessions.length - 1].pauseLatestVerdict.pendingPopupDisplay, true);
});
