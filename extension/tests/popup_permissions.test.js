"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const bg = require("../background.js");
const render = require("../render.js");
const popup = require("../popup.js");

const POPUP_HTML = fs.readFileSync(path.join(__dirname, "../popup.html"), "utf8");

test("Popup hides Allow access when permission granted, prefills selection, and preselects channel", async () => {
  const dom = new JSDOM(POPUP_HTML, { url: "https://example.com" });
  const doc = dom.window.document;

  const mockChrome = {
    permissions: {
      contains: async ({ origins }) => {
        assert.deepEqual(origins, ["http://localhost/*"]);
        return true;
      },
      request: async () => true,
    },
    storage: {
      sync: { get: async () => ({ backendUrl: "http://localhost:8000" }) },
      session: { get: async () => ({}), set: async () => {} },
    },
    tabs: {
      query: async () => [{ id: 42, url: "https://mail.google.com/mail/u/0/#inbox/abc" }],
    },
    scripting: {
      executeScript: async () => [{ result: "Selected suspicious text from page" }],
    },
    runtime: {
      sendMessage: (msg, cb) => {
        if (msg.type === "TEST_CONNECTION") {
          cb({ ok: true, status: "connected" });
        } else if (msg.type === "ANALYZE") {
          cb({
            ok: true,
            analysis: {
              verdict: "likely_scam",
              headline: "This message may be a scam.",
              tactics: [{ id: "credential_request", label: "OTP request", matched_phrase: "suspicious" }],
              safe_action: { headline: "Stop", steps: ["Do not reply."] },
            },
          });
        }
      },
    },
  };

  const ctrl = popup.initPopupController({ document: doc, chrome: mockChrome, bg, renderer: render });
  await ctrl.readyPromise;

  assert.equal(doc.getElementById("conn-status").textContent, "Connected");
  assert.equal(doc.getElementById("allow-access-btn").classList.contains("hidden"), true);
  assert.equal(doc.getElementById("popup-channel").value, "gmail");
  assert.equal(doc.getElementById("popup-text").value, "Selected suspicious text from page");

  // Run check -> result renders inline below button with Check another
  await ctrl.runAnalyze();
  const resultArea = doc.getElementById("popup-result-area");
  assert.equal(resultArea.classList.contains("hidden"), false);
  assert.match(resultArea.textContent, /HIGH RISK/);
  assert.match(resultArea.textContent, /Check another/);
});

test("Popup shows Allow access when permission missing, requests portless origin, and auto-retries pending check", async () => {
  const dom = new JSDOM(POPUP_HTML);
  const doc = dom.window.document;

  let permissionGranted = false;
  const requestedOrigins = [];
  let analyzeCalls = 0;

  const mockChrome = {
    permissions: {
      contains: async () => permissionGranted,
      request: async ({ origins }) => {
        requestedOrigins.push(origins[0]);
        permissionGranted = true;
        return true;
      },
    },
    storage: {
      sync: { get: async () => ({ backendUrl: "http://localhost:8000" }) },
      session: { get: async () => ({}), set: async () => {} },
    },
    tabs: {
      query: async () => [{ id: 1, url: "chrome://extensions" }],
    },
    scripting: {
      executeScript: async () => {
        throw new Error("Should not execute on chrome://");
      },
    },
    runtime: {
      openOptionsPage: () => {},
      sendMessage: (msg, cb) => {
        if (msg.type === "TEST_CONNECTION") {
          cb({ ok: permissionGranted, status: permissionGranted ? "connected" : "permission_required" });
        } else if (msg.type === "ANALYZE") {
          analyzeCalls += 1;
          cb({
            ok: true,
            analysis: {
              verdict: "be_careful",
              headline: "Be careful.",
              tactics: [],
              safe_action: { headline: "Verify", steps: ["Call official number."] },
            },
          });
        }
      },
    },
  };

  const ctrl = popup.initPopupController({ document: doc, chrome: mockChrome, bg, renderer: render });
  await ctrl.readyPromise;

  assert.equal(doc.getElementById("conn-status").textContent, "Needs permission");
  assert.equal(doc.getElementById("allow-access-btn").classList.contains("hidden"), false);
  assert.equal(doc.getElementById("popup-channel").value, "other");

  // User tries checking while missing permission -> queues pending check
  doc.getElementById("popup-text").value = "Pay Rs 500 processing fee";
  await ctrl.runAnalyze();
  assert.equal(analyzeCalls, 0);
  assert.match(doc.getElementById("popup-result-area").textContent, /NEEDS PERMISSION/);

  // User clicks Allow access -> requests http://localhost/* (no port!) and auto-retries!
  await ctrl.handleAllowAccessClick();
  assert.deepEqual(requestedOrigins, ["http://localhost/*"]);
  assert.equal(analyzeCalls, 1);
  assert.equal(doc.getElementById("allow-access-btn").classList.contains("hidden"), true);
  assert.equal(doc.getElementById("conn-status").textContent, "Connected");
  assert.match(doc.getElementById("popup-result-area").textContent, /BE CAREFUL/);
});

test("Popup falls back to openOptionsPage when Allow access is denied or throws", async () => {
  const dom = new JSDOM(POPUP_HTML);
  const doc = dom.window.document;
  let optionsOpened = 0;

  const mockChrome = {
    permissions: {
      contains: async () => false,
      request: async () => false,
    },
    storage: {
      sync: { get: async () => ({ backendUrl: "https://my-app.onrender.com:443" }) },
      session: { get: async () => ({}) },
    },
    tabs: { query: async () => [{ id: 9, url: "https://web.whatsapp.com/" }] },
    runtime: {
      openOptionsPage: () => {
        optionsOpened += 1;
      },
      sendMessage: (_msg, cb) => cb({ ok: false, status: "permission_required" }),
    },
  };

  const ctrl = popup.initPopupController({ document: doc, chrome: mockChrome, bg, renderer: render });
  await ctrl.readyPromise;
  assert.equal(doc.getElementById("popup-channel").value, "whatsapp");

  await ctrl.handleAllowAccessClick();
  assert.equal(optionsOpened, 1);
});
