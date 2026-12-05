"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const ext = require("../extractors.js");
const ui = require("../ui.js");
const gmail = require("../gmail.js");
const whatsapp = require("../whatsapp.js");

test("adaptBackendResponse maps verdicts, keeps top 2 verified quotes, and avoids unsafe fallback", () => {
  const text = "Your bank account will be blocked within 30 minutes. Share your OTP.";
  const adapted = ui.adaptBackendResponse(
    {
      verdict: "likely_scam",
      headline: "Pause. This shows strong signs of a scam.",
      tactics: [
        { label: "Fake authority", matched_phrase: "Your bank account will be blocked" },
        { label: "Urgent pressure", matched_phrase: "within 30 minutes" },
        { label: "Extra tactic", matched_phrase: "INVENTED QUOTE" },
      ],
      safe_action: {
        headline: "Do not share your OTP.",
        steps: ["Do not share your OTP. Contact your bank using its official app."],
      },
    },
    text
  );

  assert.equal(adapted.badge, "HIGH RISK");
  assert.equal(adapted.tactics.length, 2);
  assert.equal(adapted.tactics[0].quote, "Your bank account will be blocked");
  assert.equal(adapted.tactics[1].quote, "within 30 minutes");
  assert.equal(adapted.safeAction, "Do not share your OTP. Contact your bank using its official app.");

  // Missing/failed backend response must NEVER be labeled LOOKS OK
  const failed = ui.adaptBackendResponse(null, text);
  assert.equal(failed.badge, "NOT SURE");
});

test("showResultCard renders untrusted XSS strings safely inside Shadow DOM via textContent", () => {
  const dom = new JSDOM("<!DOCTYPE html><body></body>");
  const doc = dom.window.document;
  const xssText = '<img src=x onerror=alert(1)> Share OTP <script>alert(2)</script>';

  const card = ui.showResultCard(
    doc,
    {
      verdict: "likely_scam",
      headline: '<script>alert("xss")</script> Scam detected',
      tactics: [{ label: "<b>Fake bank</b>", matched_phrase: "<img src=x onerror=alert(1)>" }],
      safe_action: { headline: "Stop", steps: ["<svg onload=alert(1)>Do not reply"] },
    },
    xssText
  );

  const host = doc.getElementById(ui.HOST_ID);
  assert.ok(host);
  assert.ok(host.shadowRoot);
  assert.equal(card.querySelectorAll("script, img, svg, b").length, 0);
  assert.match(card.textContent, /<script>alert\("xss"\)<\/script> Scam detected/);
  assert.match(card.textContent, /<img src=x onerror=alert\(1\)>/);

  // Pressing Escape closes the result card
  card.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(host.shadowRoot.querySelector(".pause-card"), null);
});

test("Gmail controller injects button only on open email and prioritizes selected text", async () => {
  const dom = new JSDOM(`
    <div role="main">
      <div role="grid"><div role="row">Inbox item</div></div>
    </div>
  `);
  const doc = dom.window.document;
  const sentMessages = [];
  const ctrl = gmail.initGmailController({
    document: doc,
    window: dom.window,
    extractors: ext,
    ui,
    sendMessage: async (msg) => {
      sentMessages.push(msg);
      return {
        ok: true,
        analysis: {
          verdict: "be_careful",
          headline: "Be careful",
          tactics: [],
          safe_action: { headline: "Verify first", steps: ["Verify using your bank app."] },
        },
      };
    },
  });

  // In inbox list: button must NOT appear
  ctrl.syncInjectedButton();
  const host = doc.getElementById(ui.HOST_ID);
  assert.equal(host.shadowRoot.querySelector(`#${gmail.BUTTON_ID}`), null);

  // Open an email
  doc.querySelector('[role="main"]').innerHTML = `
    <h2 class="hP">Account Alert</h2>
    <div data-message-id="m1">
      <span email="alert@bank-fake.xyz">Alert</span>
      <div class="a3s">Full email body text with more details.</div>
    </div>
  `;
  ctrl.syncInjectedButton();
  const btn = host.shadowRoot.querySelector(`#${gmail.BUTTON_ID}`);
  assert.ok(btn);

  // Mock active text selection -> selection MUST take priority over full email extraction
  dom.window.getSelection = () => ({ toString: () => "Selected suspicious phrase only" });
  await ctrl.runCheck("manual");

  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].channel, "gmail");
  assert.equal(sentMessages[0].text, "Selected suspicious phrase only");
  assert.equal(sentMessages[0].sender, undefined);
  ctrl.cleanup();
});

test("WhatsApp PAUSE mode starts OFF, does nothing when OFF, and sends only clicked text when ON", async () => {
  const dom = new JSDOM(`
    <div id="app">
      <div id="pane-side"><span>Contact +91-8888888888</span></div>
      <div id="main">
        <div data-testid="msg-container" class="message-in">
          <div data-testid="msg-author">Mom New Number</div>
          <span data-testid="msg-text" id="bubble-txt">I am in hospital send Rs 18,000 urgently</span>
          <div data-testid="msg-meta">11:15 AM</div>
        </div>
      </div>
    </div>
  `);
  const doc = dom.window.document;
  const sentMessages = [];
  const ctrl = whatsapp.initWhatsAppController({
    document: doc,
    window: dom.window,
    extractors: ext,
    ui,
    sendMessage: async (msg) => {
      sentMessages.push(msg);
      return {
        ok: true,
        analysis: {
          verdict: "likely_scam",
          headline: "This message may be a scam.",
          tactics: [{ label: "Family emergency", matched_phrase: "in hospital" }],
          safe_action: { headline: "Call old number", steps: ["Call the person on their saved number."] },
        },
      };
    },
  });

  // Starts OFF
  assert.equal(ctrl.isModeOn(), false);
  assert.equal(ctrl.pill.textContent, "PAUSE mode: OFF");

  const bubbleTxt = doc.getElementById("bubble-txt");
  // Click while OFF -> ZERO extraction, ZERO messages sent
  bubbleTxt.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sentMessages.length, 0);

  // Turn ON via pill click
  ctrl.pill.click();
  assert.equal(ctrl.isModeOn(), true);
  assert.equal(ctrl.pill.textContent, "PAUSE mode: ON");

  // Click sidebar while ON -> ignored
  doc.querySelector("#pane-side span").dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sentMessages.length, 0);

  // Click message bubble while ON -> sends ONLY { type: "ANALYZE", text, channel: "whatsapp" }
  bubbleTxt.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sentMessages.length, 1);
  assert.deepEqual(sentMessages[0], {
    type: "ANALYZE",
    text: "I am in hospital send Rs 18,000 urgently",
    channel: "whatsapp",
  });
  assert.equal("sender" in sentMessages[0], false);

  const host = doc.getElementById(ui.HOST_ID);
  assert.match(host.shadowRoot.textContent, /HIGH RISK/);
  assert.doesNotMatch(host.shadowRoot.textContent, /Open full result/);
  ctrl.cleanup();
});

test("In-page Shadow DOM error card shows Fix access button on permission_required", () => {
  const dom = new JSDOM("<!DOCTYPE html><body></body>");
  const doc = dom.window.document;
  let optionsCalled = 0;

  const card = ui.showErrorCard(
    doc,
    { errorCode: "permission_required", error: "PAUSE needs access to http://localhost:8000." },
    { onFixAccess: () => { optionsCalled += 1; } }
  );

  const fixBtn = card.querySelector(".pause-fix-access-btn");
  assert.ok(fixBtn);
  assert.equal(fixBtn.textContent, "Fix access");
  fixBtn.click();
  assert.equal(optionsCalled, 1);
});
