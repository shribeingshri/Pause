"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const ext = require("../extractors.js");

test("sanitizeText strips control characters and normalizes whitespace", () => {
  const raw = "  Hello\u0000\u0007   world\r\n\r\n\r\nShare\t\tOTP  ";
  assert.equal(ext.sanitizeText(raw), "Hello world\n\nShare OTP");
});

test("truncateText caps text cleanly at 4000 characters", () => {
  const longText = "A".repeat(4500);
  const out = ext.truncateText(longText, 4000);
  assert.equal(out.length, 4000);
});

test("extractGmail extracts sender name, sender email, subject, visible body, and link destinations of open email only", () => {
  const html = `
    <div role="main">
      <h2 class="hP" data-legacy-thread-id="th-123">Urgent KYC Update Required</h2>
      <div data-message-id="msg-1" aria-expanded="false">
        <span email="old@example.com">Old Sender</span>
        <div class="a3s">Older collapsed message should be ignored.</div>
      </div>
      <div data-message-id="msg-2" aria-expanded="true">
        <span class="gD" email="Security-Alert@FakeBank.XYZ" name="HDFC Support Desk">HDFC Support Desk</span>
        <div class="a3s aiL">
          <p>Your account will be blocked tonight. <a href="http://hdfc-kyc-update.xyz/verify">Click here to verify</a>.</p>
          <p><a href="mailto:help@example.com">Email us</a></p>
          <p style="display:none">Hidden trap text <a href="https://hidden-link.example">Hidden</a></p>
          <span aria-hidden="true">Screen reader hidden noise</span>
          <div class="gmail_quote">Quoted thread reply <a href="https://quoted.example">Quoted</a></div>
        </div>
        <div class="aZo">invoice_attachment.pdf</div>
      </div>
    </div>
  `;
  const dom = new JSDOM(html);
  const res = ext.extractGmail(dom.window.document);

  assert.ok(res);
  assert.equal(res.subject, "Urgent KYC Update Required");
  assert.equal(res.sender, "security-alert@fakebank.xyz");
  assert.equal(res.senderName, "HDFC Support Desk");
  assert.deepEqual(res.links, ["http://hdfc-kyc-update.xyz/verify"]);
  assert.match(res.body, /Your account will be blocked tonight\./);
  assert.doesNotMatch(res.body, /Hidden trap text/);
  assert.doesNotMatch(res.body, /Screen reader hidden noise/);
  assert.doesNotMatch(res.body, /Quoted thread reply/);
  assert.doesNotMatch(res.body, /Older collapsed message/);
  assert.doesNotMatch(res.body, /invoice_attachment\.pdf/);
  assert.match(res.text, /From: HDFC Support Desk <security-alert@fakebank\.xyz>/);
  assert.match(res.text, /Subject: Urgent KYC Update Required/);
  assert.match(res.text, /Links: http:\/\/hdfc-kyc-update\.xyz\/verify/);
});

test("extractGmail returns null on Gmail inbox list view", () => {
  const html = `
    <div role="main">
      <div role="grid">
        <div role="row">Inbox row 1: Bank Alert</div>
        <div role="row">Inbox row 2: Delivery update</div>
      </div>
    </div>
  `;
  const dom = new JSDOM(html);
  assert.equal(ext.extractGmail(dom.window.document), null);
});

test("extractWhatsAppBubble extracts only clicked bubble text and excludes metadata/contacts", () => {
  const html = `
    <div id="app">
      <div id="pane-side">
        <div data-testid="chat-list"><span>Secret Contact +91-9999999999</span></div>
      </div>
      <div id="main">
        <header data-testid="conversation-header"><span>Group Name: Family Chat</span></header>
        <div data-testid="conversation-panel-messages">
          <div data-testid="msg-container" class="message-in">
            <div data-testid="msg-author">+91 98765 43210</div>
            <div class="copyable-text" data-pre-plain-text="[10:30 am, 05/12/2026] Scammer Name: ">
              <span data-testid="msg-text" class="selectable-text copyable-text">
                <span>Your parcel is held at customs. Pay Rs 500 now.</span>
                <span>Your parcel is held at customs. Pay Rs 500 now.</span>
              </span>
            </div>
            <div data-testid="msg-meta">10:30 AM</div>
          </div>
          <div data-testid="msg-container" class="message-out">
            <span data-testid="msg-text">Other message in conversation</span>
          </div>
        </div>
      </div>
    </div>
  `;
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  const targetSpan = doc.querySelector('[data-testid="msg-text"] span');
  const extracted = ext.extractWhatsAppBubble(targetSpan);

  assert.ok(extracted);
  assert.equal(extracted.text, "Your parcel is held at customs. Pay Rs 500 now.");
  assert.doesNotMatch(extracted.text, /98765/);
  assert.doesNotMatch(extracted.text, /Scammer Name/);
  assert.doesNotMatch(extracted.text, /Family Chat/);
  assert.doesNotMatch(extracted.text, /10:30 AM/);
  assert.doesNotMatch(extracted.text, /Other message/);

  // Non-bubble targets (sidebar / header) must return null
  const sidebarEl = doc.querySelector("#pane-side span");
  assert.equal(ext.extractWhatsAppBubble(sidebarEl), null);
  const headerEl = doc.querySelector("header span");
  assert.equal(ext.extractWhatsAppBubble(headerEl), null);
});

test("extractWhatsAppBubble returns null for empty or hidden message bubbles", () => {
  const html = `
    <div id="main">
      <div data-testid="msg-container" hidden>
        <span data-testid="msg-text">Hidden bubble</span>
      </div>
      <div data-testid="msg-container" id="empty-bubble">
        <span data-testid="msg-text">   \u0000  </span>
      </div>
    </div>
  `;
  const dom = new JSDOM(html);
  const doc = dom.window.document;
  assert.equal(ext.extractWhatsAppBubble(doc.querySelector("[hidden] span")), null);
  assert.equal(ext.extractWhatsAppBubble(doc.querySelector("#empty-bubble span")), null);
});
