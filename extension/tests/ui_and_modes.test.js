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

test("Gmail controller initializes, auto-analyses opened emails with deduplication, updates on navigation, and respects OFF toggle", async () => {
  const dom = new JSDOM(`
    <div role="main">
      <div role="grid"><div role="row">Inbox item</div></div>
    </div>
  `);
  const doc = dom.window.document;
  const sentMessages = [];
  let persistedAutoCheck = true;

  const ctrl = gmail.initGmailController({
    document: doc,
    window: dom.window,
    extractors: ext,
    ui,
    syncStorage: {
      get: async () => ({ gmailAutoCheck: true }),
      set: async (obj) => {
        if ("gmailAutoCheck" in obj) persistedAutoCheck = obj.gmailAutoCheck;
      },
    },
    sendMessage: async (msg) => {
      sentMessages.push(msg);
      const isScam = msg.text.includes("hdfc-kyc-update.xyz");
      return {
        ok: true,
        analysis: {
          verdict: isScam ? "likely_scam" : "looks_ok",
          headline: isScam ? "This email may be a scam." : "No obvious scam signs found.",
          tactics: isScam
            ? [{ id: "link_or_download", label: "Suspicious link", matched_phrase: "http://hdfc-kyc-update.xyz" }]
            : [],
          safe_action: {
            headline: isScam ? "Do not click" : "Stay alert",
            steps: [isScam ? "Do not click unknown links." : "Never share OTPs."],
          },
        },
      };
    },
  });

  await ctrl.readyPromise;
  const host = doc.getElementById(ui.HOST_ID);
  const dock = host.shadowRoot.getElementById(ui.GMAIL_DOCK_ID);
  assert.ok(dock);
  // Inbox view -> no automatic email analysis
  assert.equal(sentMessages.length, 0);
  assert.match(dock.textContent, /Auto-check: ON/);

  // 1. Open Email 1 (scam with disguised hyperlink) -> automatically analyses without clicking a button
  doc.querySelector('[role="main"]').innerHTML = `
    <h2 class="hP">KYC Suspended</h2>
    <div data-message-id="msg-101">
      <span class="gD" email="support@fake-bank.xyz" name="Bank Alert">Bank Alert</span>
      <div class="a3s">Verify now: <a href="http://hdfc-kyc-update.xyz">Update KYC</a></div>
    </div>
  `;
  await ctrl.syncGmailState();
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].sender, "support@fake-bank.xyz");
  assert.match(sentMessages[0].text, /http:\/\/hdfc-kyc-update\.xyz/);
  assert.match(dock.textContent, /HIGH RISK/);

  // 2. Repeated DOM sync on Email 1 -> deduplicated, NO second API call
  await ctrl.syncGmailState();
  assert.equal(sentMessages.length, 1);

  // Click Details -> opens full PauseUI result card
  host.shadowRoot.getElementById("pause-gmail-details-btn").click();
  assert.ok(host.shadowRoot.querySelector(".pause-card"));
  assert.match(host.shadowRoot.querySelector(".pause-card").textContent, /Show more/);

  // 3. Navigate to Email 2 -> automatically analyses Email 2 and updates overlay
  doc.querySelector('[role="main"]').innerHTML = `
    <h2 class="hP">Weekly Team Sync</h2>
    <div data-message-id="msg-202">
      <span class="gD" email="colleague@company.com" name="Priya">Priya</span>
      <div class="a3s">See you at 4 PM for our project standup.</div>
    </div>
  `;
  await ctrl.syncGmailState();
  assert.equal(sentMessages.length, 2);
  assert.match(dock.textContent, /NO STRONG SCAM SIGNALS FOUND/);

  // 4. Toggle Auto-check OFF inside Gmail -> opening Email 3 does NOT auto-send
  host.shadowRoot.getElementById("pause-gmail-toggle-btn").click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(persistedAutoCheck, false);
  assert.equal(ctrl.isAutoCheckOn(), false);

  doc.querySelector('[role="main"]').innerHTML = `
    <h2 class="hP">Email 3</h2>
    <div data-message-id="msg-303">
      <span email="sender@example.com">Sender</span>
      <div class="a3s">Unchecked email while protection is OFF.</div>
    </div>
  `;
  await ctrl.syncGmailState();
  assert.equal(sentMessages.length, 2);
  assert.match(dock.textContent, /Auto-check is OFF/);

  // Manual check with active text selection -> selection takes priority
  dom.window.getSelection = () => ({ toString: () => "Selected suspicious phrase only" });
  await ctrl.runCheck("manual");
  assert.equal(sentMessages.length, 3);
  assert.equal(sentMessages[2].text, "Selected suspicious phrase only");
  assert.equal(sentMessages[2].sender, undefined);
  ctrl.cleanup();
});

test("Gmail controller never marks an email safe when backend fails", async () => {
  const dom = new JSDOM(`
    <div role="main">
      <h2 class="hP">Urgent Notice</h2>
      <div data-message-id="msg-err">
        <span email="unknown@example.com">Unknown</span>
        <div class="a3s">Please reply urgently.</div>
      </div>
    </div>
  `);
  const doc = dom.window.document;
  const ctrl = gmail.initGmailController({
    document: doc,
    window: dom.window,
    extractors: ext,
    ui,
    syncStorage: { get: async () => ({ gmailAutoCheck: true }) },
    sendMessage: async () => ({
      ok: false,
      errorCode: "server_unreachable",
      error: "Pause server is not running at http://localhost:8000.",
    }),
  });

  await ctrl.readyPromise;
  const dock = doc.getElementById(ui.HOST_ID).shadowRoot.getElementById(ui.GMAIL_DOCK_ID);
  assert.match(dock.textContent, /COULD NOT CHECK/);
  assert.doesNotMatch(dock.textContent, /LOOKS OK/);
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

test("WhatsApp Web Auto incoming starts OFF by default and only analyses new .message-in bubbles when opted in", async () => {
  const dom = new JSDOM(`
    <div id="app">
      <div id="pane-side"><span>Chat list item +91-7777777777</span></div>
      <div id="main">
        <div data-testid="conversation-panel-messages">
          <div data-testid="msg-container" class="message-in">
            <span data-testid="msg-text">Existing message already in chat</span>
          </div>
        </div>
      </div>
    </div>
  `);
  const doc = dom.window.document;
  const sentMessages = [];
  let savedAuto = false;

  const ctrl = whatsapp.initWhatsAppController({
    document: doc,
    window: dom.window,
    extractors: ext,
    ui,
    syncStorage: {
      get: async () => ({ whatsappAutoCheck: false }),
      set: async (obj) => {
        if ("whatsappAutoCheck" in obj) savedAuto = obj.whatsappAutoCheck;
      },
    },
    sendMessage: async (msg) => {
      sentMessages.push(msg);
      return {
        ok: true,
        analysis: {
          verdict: "likely_scam",
          headline: "This message may be a scam.",
          tactics: [{ id: "credential_request", label: "OTP request", matched_phrase: "Share your OTP" }],
          safe_action: { headline: "Stop", steps: ["Never share your OTP."] },
        },
      };
    },
  });

  await ctrl.readyPromise;
  // Default must be OFF
  assert.equal(ctrl.isAutoCheckOn(), false);
  assert.equal(ctrl.autoPill.textContent, "Auto incoming: OFF");

  const chatPanel = doc.querySelector('[data-testid="conversation-panel-messages"]');
  const makeBubble = (cls, text) => {
    const b = doc.createElement("div");
    b.setAttribute("data-testid", "msg-container");
    b.className = cls;
    const sp = doc.createElement("span");
    sp.setAttribute("data-testid", "msg-text");
    sp.textContent = text;
    b.appendChild(sp);
    return b;
  };

  // New incoming message while OFF -> zero API calls
  const msgWhileOff = makeBubble("message-in", "Share your OTP now");
  chatPanel.appendChild(msgWhileOff);
  ctrl.processAddedIncomingNodes([msgWhileOff]);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sentMessages.length, 0);

  // Opt IN via pill click -> persisted and active
  ctrl.autoPill.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(savedAuto, true);
  assert.equal(ctrl.isAutoCheckOn(), true);
  assert.equal(ctrl.autoPill.textContent, "Auto incoming: ON");

  // Outgoing message (.message-out) -> ignored
  const outgoing = makeBubble("message-out", "Share your OTP now");
  chatPanel.appendChild(outgoing);
  ctrl.processAddedIncomingNodes([outgoing]);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sentMessages.length, 0);

  // Incoming message in #pane-side chat list -> ignored
  const sidebarMsg = makeBubble("message-in", "Sidebar scam text");
  doc.getElementById("pane-side").appendChild(sidebarMsg);
  ctrl.processAddedIncomingNodes([sidebarMsg]);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sentMessages.length, 0);

  // New incoming message in open chat while ON -> analysed once and shows warning card
  const incomingScam = makeBubble("message-in", "Your KYC is blocked. Share your OTP immediately.");
  chatPanel.appendChild(incomingScam);
  ctrl.processAddedIncomingNodes([incomingScam]);
  ctrl.processAddedIncomingNodes([incomingScam]); // duplicate event ignored
  await new Promise((r) => setTimeout(r, 25));

  assert.equal(sentMessages.length, 1);
  assert.deepEqual(sentMessages[0], {
    type: "ANALYZE",
    text: "Your KYC is blocked. Share your OTP immediately.",
    channel: "whatsapp",
  });
  const host = doc.getElementById(ui.HOST_ID);
  assert.match(host.shadowRoot.textContent, /HIGH RISK/);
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
