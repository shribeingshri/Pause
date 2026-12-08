"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const render = require("../render.js");

test("renderVerdictCard displays all 4 verdict states with icon, label, and safe action", () => {
  const dom = new JSDOM("<!DOCTYPE html><body></body>");
  const doc = dom.window.document;

  const cases = [
    ["likely_scam", "HIGH RISK"],
    ["be_careful", "BE CAREFUL"],
    ["looks_ok", "NO STRONG SCAM SIGNALS FOUND"],
    ["not_sure", "NOT SURE"],
  ];

  for (const [verdict, expectedBadge] of cases) {
    const card = render.renderVerdictCard(
      doc,
      {
        verdict,
        headline: `Headline for ${verdict}`,
        tactics: [{ id: "credential_request", label: "OTP request", matched_phrase: "Share OTP" }],
        safe_action: { headline: "Stop", steps: ["Do not reply right away."] },
      },
      "Share OTP now"
    );
    assert.match(card.textContent, new RegExp(expectedBadge));
    assert.match(card.textContent, /Do not reply right away\./);
  }
});

test("Show more toggle expands details, claims vs reality, copy/WhatsApp, and rescue checklist", () => {
  const dom = new JSDOM("<!DOCTYPE html><body></body>");
  const doc = dom.window.document;
  let copiedText = "";
  dom.window.navigator.clipboard = {
    writeText: async (txt) => {
      copiedText = txt;
    },
  };

  const card = render.renderVerdictCard(
    doc,
    {
      verdict: "likely_scam",
      headline: "This may be a scam.",
      tactics: [
        { id: "fear_threat_arrest", label: "Arrest threat", matched_phrase: "digital arrest", explanation: "Uses fear." },
        { id: "urgency_deadline", label: "Urgent pressure", matched_phrase: "within 1 hour", explanation: "Rushes you." },
        { id: "secrecy_isolation", label: "Secrecy", matched_phrase: "do not tell anyone", explanation: "Isolates you." },
      ],
      safe_action: { headline: "Hang up", steps: ["Hang up right away."] },
      do_not: ["Do not send money."],
      check_with_someone_message: "Please help me check this call.",
      whatsapp_share_url: "https://wa.me/?text=Please%20help%20me%20check%20this%20call.",
    },
    "You are under digital arrest within 1 hour, do not tell anyone."
  );

  const showMoreBtn = card.querySelector(".pause-show-more-btn");
  const detailsPanel = card.querySelector(".pause-details");
  assert.equal(showMoreBtn.getAttribute("aria-expanded"), "false");
  assert.equal(detailsPanel.classList.contains("pause-hidden"), true);

  // Toggle Show more -> Show less
  showMoreBtn.click();
  assert.equal(showMoreBtn.getAttribute("aria-expanded"), "true");
  assert.equal(showMoreBtn.textContent, "Show less");
  assert.equal(detailsPanel.classList.contains("pause-hidden"), false);

  // All 3 tactics, claims vs reality, do_not, trust message, uncertainty note present
  assert.match(detailsPanel.textContent, /Secrecy/);
  assert.match(detailsPanel.textContent, /Claims vs reality:/);
  assert.match(detailsPanel.textContent, /Do not send money\./);
  assert.match(detailsPanel.textContent, /Please help me check this call\./);
  assert.match(detailsPanel.textContent, /PAUSE uses rules and AI models/);

  const waLink = detailsPanel.querySelector("a.pause-btn-whatsapp");
  assert.equal(waLink.href, "https://wa.me/?text=Please%20help%20me%20check%20this%20call.");

  const copyBtn = detailsPanel.querySelector(".pause-copy-btn");
  copyBtn.click();
  assert.equal(copiedText, "Please help me check this call.");

  // Rescue checklist starts collapsed and expands on click
  const rescueBtn = detailsPanel.querySelector(".pause-rescue-toggle");
  const rescueBox = detailsPanel.querySelector(".pause-rescue-box");
  assert.equal(rescueBtn.getAttribute("aria-expanded"), "false");
  assert.equal(rescueBox.classList.contains("pause-hidden"), true);
  rescueBtn.click();
  assert.equal(rescueBtn.getAttribute("aria-expanded"), "true");
  assert.equal(rescueBox.classList.contains("pause-hidden"), false);
  assert.match(rescueBox.textContent, /1930/);
  assert.match(rescueBox.textContent, /cybercrime\.gov\.in/);
  assert.match(rescueBox.textContent, /Chakshu/);

  // Collapse Show more again
  showMoreBtn.click();
  assert.equal(showMoreBtn.getAttribute("aria-expanded"), "false");
  assert.equal(detailsPanel.classList.contains("pause-hidden"), true);
});

test("renderVerdictCard renders XSS payloads strictly via textContent with zero injected tags", () => {
  const dom = new JSDOM("<!DOCTYPE html><body></body>");
  const doc = dom.window.document;
  const xss = '<img src=x onerror=alert(1)>';

  const card = render.renderVerdictCard(
    doc,
    {
      verdict: "likely_scam",
      headline: `${xss} Scam alert`,
      tactics: [{ id: "link_or_download", label: xss, matched_phrase: xss, explanation: xss }],
      safe_action: { headline: "Stop", steps: [`Avoid ${xss}`] },
      do_not: [xss],
      check_with_someone_message: xss,
    },
    xss
  );

  assert.equal(card.querySelectorAll("img, script, svg, iframe").length, 0);
  assert.match(card.textContent, /<img src=x onerror=alert\(1\)>/);
});
