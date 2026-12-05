"use strict";

const VERDICT_LABELS = {
  likely_scam: "HIGH RISK",
  be_careful: "BE CAREFUL",
  looks_ok: "LOOKS OK",
  not_sure: "NOT SURE",
};

const SCAM_TYPE_LABELS = {
  authority_digital_arrest: "Fake police or government call",
  kyc_bank: "Fake bank or OTP message",
  parcel_romance_extortion: "Fake parcel or emergency money request",
  job_offer: "Fake job or task offer",
  financial_investment: "Fake loan or money investment",
  reward_lottery: "Fake prize or lottery win",
  tech_support: "Fake tech support or screen-share request",
  general_scam_spam: "Possible scam message",
  legit: "No scam signs found",
};

function renderState(payload) {
  const root = document.getElementById("result-root");
  const channelPill = document.getElementById("channel-pill");
  root.textContent = "";

  if (!payload) {
    const c = document.createElement("div");
    c.className = "card";
    c.textContent = "No check result yet. Click Check this email with PAUSE in Gmail or turn on PAUSE mode in WhatsApp Web.";
    root.appendChild(c);
    return;
  }

  channelPill.textContent = payload.channel || "web";

  if (payload.status === "loading") {
    const c = document.createElement("div");
    c.className = "card";
    c.textContent = "Checking...";
    root.appendChild(c);
    return;
  }

  if (payload.status === "error") {
    const err = document.createElement("div");
    err.className = "error-box";
    err.textContent = payload.error || "Could not reach PAUSE. Check the address in settings.";
    root.appendChild(err);
    return;
  }

  const data = payload.analysis;
  if (!data) return;

  const vBox = document.createElement("div");
  vBox.className = `verdict-box verdict-${data.verdict}`;

  const badges = document.createElement("div");
  const b1 = document.createElement("span");
  b1.className = "badge";
  b1.textContent = VERDICT_LABELS[data.verdict] || "NOT SURE";
  const b2 = document.createElement("span");
  b2.className = "badge";
  b2.textContent = `${data.confidence} confidence`;
  badges.appendChild(b1);
  badges.appendChild(b2);

  const h2 = document.createElement("h2");
  h2.style.margin = "8px 0 4px";
  h2.style.fontSize = "17px";
  h2.textContent = data.headline;

  const sum = document.createElement("p");
  sum.style.margin = "0";
  sum.textContent = data.summary;

  vBox.appendChild(badges);
  vBox.appendChild(h2);
  vBox.appendChild(sum);
  root.appendChild(vBox);

  const metaCard = document.createElement("div");
  metaCard.className = "card";
  const catLine = document.createElement("div");
  const catLabel = document.createElement("strong");
  catLabel.textContent = "Type: ";
  const catVal = document.createElement("span");
  catVal.textContent = SCAM_TYPE_LABELS[data.scam_type] || data.scam_type;
  catLine.appendChild(catLabel);
  catLine.appendChild(catVal);
  metaCard.appendChild(catLine);

  if (data.evidence_phrases && data.evidence_phrases.length > 0) {
    const pTitle = document.createElement("div");
    pTitle.style.marginTop = "8px";
    pTitle.style.fontWeight = "600";
    pTitle.textContent = "Words that raised concern:";
    metaCard.appendChild(pTitle);

    const chips = document.createElement("div");
    chips.style.marginTop = "4px";
    data.evidence_phrases.forEach((p) => {
      const chip = document.createElement("span");
      chip.className = "phrase-chip";
      chip.textContent = p;
      chips.appendChild(chip);
    });
    metaCard.appendChild(chips);
  }
  root.appendChild(metaCard);

  if (data.tactics && data.tactics.length > 0) {
    const tCard = document.createElement("div");
    tCard.className = "card";
    const tHead = document.createElement("strong");
    tHead.textContent = "Why we flagged it";
    tCard.appendChild(tHead);

    const tWrap = document.createElement("div");
    tWrap.style.marginTop = "8px";
    data.tactics.forEach((t) => {
      const item = document.createElement("div");
      item.className = "tactic-card";
      const name = document.createElement("strong");
      name.textContent = t.label;
      const desc = document.createElement("div");
      desc.className = "muted";
      desc.textContent = t.explanation;
      item.appendChild(name);
      item.appendChild(desc);
      tWrap.appendChild(item);
    });
    tCard.appendChild(tWrap);
    root.appendChild(tCard);
  }

  const actCard = document.createElement("div");
  actCard.className = "card";
  const actTitle = document.createElement("strong");
  actTitle.textContent = data.safe_action.headline;
  actCard.appendChild(actTitle);

  const ul = document.createElement("ul");
  data.safe_action.steps.forEach((s) => {
    const li = document.createElement("li");
    li.textContent = s;
    ul.appendChild(li);
  });
  actCard.appendChild(ul);
  root.appendChild(actCard);

  const waBtn = document.createElement("a");
  waBtn.className = "btn btn-whatsapp";
  waBtn.style.minHeight = "40px";
  waBtn.href = data.whatsapp_share_url;
  waBtn.target = "_blank";
  waBtn.rel = "noopener noreferrer";
  waBtn.textContent = "Ask someone you trust on WhatsApp";
  root.appendChild(waBtn);
}

document.addEventListener("DOMContentLoaded", async () => {
  const storageArea = chrome.storage.session || chrome.storage.local;
  const stored = await storageArea.get("pauseLatestVerdict");
  renderState(stored.pauseLatestVerdict);

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if ((areaName === "session" || areaName === "local") && changes.pauseLatestVerdict) {
      renderState(changes.pauseLatestVerdict.newValue);
    }
  });
});
