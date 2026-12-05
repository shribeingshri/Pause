"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const HTML_PATH = path.resolve(__dirname, "../../static/whatsapp_demo.html");
const CSS_PATH = path.resolve(__dirname, "../../static/whatsapp_demo.css");
const SIM_MODULE = require("../../static/whatsapp_demo.js");

function buildSampleResponse(overrides = {}) {
  return {
    verdict: "likely_scam",
    confidence: "high",
    headline: "Pause. This shows strong signs of a scam.",
    summary: "Multiple manipulation signals were found.",
    scam_type: "kyc_bank",
    stage: "both",
    tactics: [
      {
        id: "credential_request",
        label: "OTP, PIN, or Credential Request",
        matched_phrase: "enter your OTP",
        explanation: "Asks for an OTP or password.",
        severity: "high",
      },
    ],
    evidence_phrases: ["enter your OTP"],
    safe_action: {
      headline: "Do not share any OTP, PIN, or password.",
      steps: ["Stop replying right away.", "Open your official banking app directly."],
    },
    do_not: ["Do not share OTPs."],
    check_with_someone_message: "Can you help me check this?",
    whatsapp_share_url: "https://wa.me/?text=test",
    analysis_mode: "rules+ml",
    ml_signal: {
      model_name: "sms_classifier",
      predicted_class: "scam",
      predicted_category: "kyc_bank",
      score: 0.94,
      reliable: true,
      note: "Uncalibrated TF-IDF + LogisticRegression score (not a calibrated probability).",
    },
    url_intelligence: [],
    ...overrides,
  };
}

function createDomHarness(customFetch) {
  const html = fs.readFileSync(HTML_PATH, "utf8");
  const dom = new JSDOM(html, { url: "http://localhost:8000/whatsapp-demo" });
  const defaultFetch = async (url, opts = {}) => {
    if (String(url).endsWith("/healthz")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: "ok",
          models_loaded: { sms_classifier: true },
          llm_configured: false,
          urlhaus_configured: true,
          version: "1.2.0",
        }),
      };
    }
    const body = JSON.parse(opts.body || "{}");
    const text = String(body.text || "");
    const isLegit =
      text.includes("reached Pune safely") ||
      text.includes("NEVER share this OTP") ||
      text.includes("Do not share your OTP") ||
      text.includes("Acct XX4521");
    return {
      ok: true,
      status: 200,
      json: async () =>
        isLegit
          ? buildSampleResponse({
              verdict: "looks_ok",
              headline: "No obvious scam signs detected.",
              summary: "Looks like a normal message.",
              tactics: [],
              evidence_phrases: [],
            })
          : buildSampleResponse(),
    };
  };

  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    return (customFetch || defaultFetch)(url, opts);
  };

  const sim = SIM_MODULE.createWhatsAppSimulator({
    document: dom.window.document,
    fetchImpl,
    requestTimeoutMs: 120,
    demoIntervalMs: 25,
  });

  return { dom, doc: dom.window.document, sim, calls };
}

test("WhatsApp Simulator loads all 10 scenarios, shows prototype disclosure, and switches chats", async () => {
  const { doc, sim, calls } = createDomHarness();
  await sim.readyPromise;

  assert.equal(SIM_MODULE.PRELOADED_SCENARIOS.length, 10);
  const chatItems = doc.querySelectorAll(".wa-chat-item");
  assert.equal(chatItems.length, 10);

  // Verify disclosure text
  const disclosure = doc.querySelector(".wa-disclosure-bar").textContent;
  assert.match(disclosure, /PAUSE WhatsApp Simulator — Interactive prototype/);
  assert.match(disclosure, /Real WhatsApp integration is a proposed future implementation/);

  // Every analyze call uses channel: "whatsapp"
  const analyzeCalls = calls.filter((c) => c.url === "/api/analyze");
  assert.ok(analyzeCalls.length >= 2);
  for (const call of analyzeCalls) {
    const parsed = JSON.parse(call.opts.body);
    assert.equal(parsed.channel, "whatsapp");
  }

  // Switch through all 10 scenarios cleanly
  for (const sc of SIM_MODULE.PRELOADED_SCENARIOS) {
    await sim.selectConversation(sc.id, { openMobileChat: true });
    assert.equal(sim.getActiveScenarioId(), sc.id);
    assert.equal(doc.getElementById("active-contact-name").textContent, sc.contactName);
  }
});

test("Custom outgoing and simulated incoming messages work, and search/filter + mobile toggle respond", async () => {
  const { doc, sim } = createDomHarness();
  await sim.readyPromise;

  // Mobile toggle: starts at list, selecting opens chat, clicking Back returns to list
  const shell = doc.getElementById("wa-simulator-app");
  assert.equal(shell.dataset.mobileView, "list");
  await sim.selectConversation("hinglish_bank_fraud", { openMobileChat: true });
  assert.equal(shell.dataset.mobileView, "chat");
  doc.getElementById("mobile-back-btn").click();
  assert.equal(shell.dataset.mobileView, "list");

  // Responsive stylesheet check
  const css = fs.readFileSync(CSS_PATH, "utf8");
  assert.match(css, /@media \(max-width: 860px\)/);
  assert.match(css, /data-mobile-view="list"/);

  // Search filter
  const searchInput = doc.getElementById("chat-search-input");
  searchInput.value = "Hinglish";
  searchInput.dispatchEvent(new doc.defaultView.Event("input"));
  assert.equal(doc.querySelectorAll(".wa-chat-item").length, 1);
  searchInput.value = "";
  searchInput.dispatchEvent(new doc.defaultView.Event("input"));
  assert.equal(doc.querySelectorAll(".wa-chat-item").length, 10);

  // Send custom outgoing message
  const input = doc.getElementById("composer-input");
  input.value = "Main abhi branch ja kar check karta hoon.";
  doc.getElementById("composer-form").dispatchEvent(new doc.defaultView.Event("submit", { cancelable: true }));
  await new Promise((r) => setTimeout(r, 10));

  const outgoingBubbles = doc.querySelectorAll(".wa-msg-row.outgoing .wa-bubble-text");
  assert.equal(outgoingBubbles[outgoingBubbles.length - 1].textContent, "Main abhi branch ja kar check karta hoon.");
  assert.ok(doc.querySelectorAll(".wa-read-ticks").length >= 1);

  // Send custom simulated incoming message with XSS payload -> auto-analysed safely via textContent
  input.value = "<img src=x onerror=alert(1)> Share your OTP immediately";
  doc.getElementById("send-incoming-btn").click();
  await new Promise((r) => setTimeout(r, 25));

  assert.equal(doc.querySelectorAll("img[onerror]").length, 0);
  const cards = doc.querySelectorAll(".pause-inline-card.verdict-likely_scam");
  assert.ok(cards.length >= 1);
  // Uncalibrated confidence must NOT be rendered
  assert.ok(!cards[cards.length - 1].textContent.includes("Calibrated confidence"));
});

test("URLhaus match_found and not_found states render accurately and never describe unknown URLs as safe", async () => {
  const { doc, sim } = createDomHarness(async (url, opts) => {
    if (String(url).endsWith("/healthz")) {
      return { ok: true, status: 200, json: async () => ({ status: "ok", models_loaded: {}, llm_configured: false, urlhaus_configured: true, version: "1.2.0" }) };
    }
    const { text } = JSON.parse(opts.body);
    if (text.includes("evil-malware.example")) {
      return {
        ok: true,
        status: 200,
        json: async () =>
          buildSampleResponse({
            url_intelligence: [
              {
                url: "http://evil-malware.example/drop.exe",
                hostname: "evil-malware.example",
                match_status: "match_found",
                threat_type: "malware_download",
                url_status: "online",
                message: "Known malware-distribution URL detected.",
                source: "URLhaus",
              },
            ],
          }),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () =>
        buildSampleResponse({
          verdict: "be_careful",
          url_intelligence: [
            {
              url: "https://unlisted-domain.example/form",
              hostname: "unlisted-domain.example",
              match_status: "not_found",
              message: "URL not found in URLhaus database.",
              source: "URLhaus",
            },
          ],
        }),
    };
  });
  await sim.readyPromise;

  await sim.appendMessage(sim.getActiveScenarioId(), "incoming", "Download http://evil-malware.example/drop.exe");
  const matchBox = doc.querySelector(".pause-urlhaus-item.match");
  assert.ok(matchBox);
  assert.match(matchBox.textContent, /URLhaus: KNOWN MALWARE URL/);

  await sim.appendMessage(sim.getActiveScenarioId(), "incoming", "Check https://unlisted-domain.example/form");
  const items = doc.querySelectorAll(".pause-urlhaus-item");
  const notFoundText = items[items.length - 1].textContent;
  assert.match(notFoundText, /URL not found in URLhaus database\./);
  assert.ok(!/this url is safe/i.test(notFoundText));
});

test("API timeout and offline errors never invent a verdict and recover on Retry", async () => {
  let shouldFail = true;
  let mode = "offline";
  const { doc, sim } = createDomHarness(async (url, opts = {}) => {
    if (String(url).endsWith("/healthz")) {
      return { ok: false, status: 503, json: async () => ({}) };
    }
    if (shouldFail) {
      if (mode === "timeout") {
        return new Promise((_resolve, reject) => {
          if (opts.signal) {
            opts.signal.addEventListener("abort", () => {
              const err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            });
          }
        });
      }
      throw new Error("Network offline");
    }
    return { ok: true, status: 200, json: async () => buildSampleResponse() };
  });
  await sim.readyPromise;

  // Offline error -> state-error card, zero fake verdict pills
  const errorCards = doc.querySelectorAll(".pause-inline-card.state-error");
  assert.ok(errorCards.length >= 1);
  assert.equal(doc.querySelectorAll(".pause-verdict-pill").length, 0);

  // Timeout error -> state-error card mentioning timed out
  mode = "timeout";
  await sim.appendMessage(sim.getActiveScenarioId(), "incoming", "Timeout check message");
  const allErrors = doc.querySelectorAll(".pause-inline-card.state-error");
  assert.match(allErrors[allErrors.length - 1].textContent, /timed out/i);

  // Retry succeeds when backend comes back online
  shouldFail = false;
  const retryBtn = allErrors[allErrors.length - 1].querySelector("button");
  retryBtn.click();
  await new Promise((r) => setTimeout(r, 25));
  assert.ok(doc.querySelectorAll(".pause-verdict-pill").length >= 1);
});

test("Live Demo mode starts, pauses, resumes, and stops cleanly using real backend pipeline", async () => {
  const { doc, sim } = createDomHarness();
  await sim.readyPromise;

  assert.equal(sim.getLiveDemoState(), "idle");
  doc.getElementById("live-demo-start-btn").click();
  assert.equal(sim.getLiveDemoState(), "running");

  await new Promise((r) => setTimeout(r, 35));
  // Pause demo
  doc.getElementById("live-demo-pause-btn").click();
  assert.equal(sim.getLiveDemoState(), "paused");
  assert.equal(doc.getElementById("live-demo-pause-btn").textContent, "Resume Demo");

  // Resume demo
  doc.getElementById("live-demo-pause-btn").click();
  assert.equal(sim.getLiveDemoState(), "running");

  // Stop demo
  doc.getElementById("live-demo-stop-btn").click();
  assert.equal(sim.getLiveDemoState(), "idle");
  assert.ok(!doc.getElementById("live-demo-start-btn").classList.contains("hidden"));
});
