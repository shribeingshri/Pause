"use strict";

const SCAM_TYPE_DISPLAY = {
  authority_digital_arrest: "Digital Arrest / Police or Govt Impersonation",
  kyc_bank: "Bank KYC / OTP / Account Block Scam",
  parcel_romance_extortion: "Fake Courier / Emergency Money Scam",
  job_offer: "Fake Job / Task Deposit Scam",
  financial_investment: "Investment / Loan Fee Scam",
  reward_lottery: "Fake Lottery / Cashback Scam",
  tech_support: "Tech Support / Remote-Access Scam",
  general_scam_spam: "Suspicious Fraud / Spam Message",
  legit: "No Scam Pattern Detected",
};

const VERDICT_DISPLAY = {
  likely_scam: "Scam Detected",
  be_careful: "Be Careful",
  looks_ok: "No Strong Scam Signals Found",
  not_sure: "Not Sure",
};

const INCIDENT_GUIDES = {
  money_transferred: {
    title: "If you already transferred money",
    steps: [
      "Call your bank's fraud helpline immediately and ask them to freeze or dispute the transaction.",
      "Call 1930 (India National Cyber Crime Helpline) right away—fast reporting can put a lien on the scammer's account.",
      "Save screenshots of the UPI transaction ID (UTR), bank SMS, chat messages, and caller number.",
      "File a formal complaint at https://cybercrime.gov.in and note your acknowledgement number for your bank.",
    ],
  },
  otp_pin_shared: {
    title: "If you shared an OTP, ATM PIN, or UPI PIN",
    steps: [
      "Contact your bank immediately to temporarily block your debit/credit card, UPI, and net banking.",
      "Change your net banking password, mobile banking PIN, and UPI PIN from your official banking app.",
      "Check your recent bank statement and SMS alerts for any unauthorized debits.",
      "If any money was debited, call 1930 and report at https://cybercrime.gov.in immediately.",
    ],
  },
  bank_card_shared: {
    title: "If you shared card number, CVV, or bank login details",
    steps: [
      "Block or hotlist your debit/credit card right away using your bank's official app or customer care.",
      "Change your internet banking password and turn off international/online card transactions temporarily.",
      "Never accept any follow-up call offering to 'cancel' the fraud by asking for another OTP.",
      "Report the suspicious number or link on Sanchar Saathi Chakshu (sancharsaathi.gov.in).",
    ],
  },
  aadhaar_docs_shared: {
    title: "If you shared Aadhaar, PAN, or identity photos",
    steps: [
      "Lock your Aadhaar biometrics through the official mAadhaar app or myaadhaar.uidai.gov.in.",
      "Keep an eye on your credit report (CIBIL) for any unknown loan inquiries over the coming weeks.",
      "Save the chat/email where you sent the documents and report it at https://cybercrime.gov.in.",
    ],
  },
  remote_app_installed: {
    title: "If you installed AnyDesk, TeamViewer, QuickSupport, or similar",
    steps: [
      "Turn off Wi-Fi and mobile data immediately so the remote session disconnects right now.",
      "Uninstall the remote-access app (AnyDesk / TeamViewer / QuickSupport / RustDesk) from your phone or computer.",
      "Call your bank from a DIFFERENT phone to freeze net banking / UPI temporarily if you opened any financial app.",
      "Ask a trusted, technically confident family member or local service center to verify no unknown apps remain.",
    ],
  },
  suspicious_link_opened: {
    title: "If you opened a suspicious link or downloaded an APK file",
    steps: [
      "Do not install any APK file that downloaded; delete it from your Downloads folder.",
      "If you typed any passwords on that webpage, change those passwords immediately on the real official website.",
      "Turn off mobile data/Wi-Fi briefly if your phone installed an unknown app, uninstall it, and run a built-in Play Protect / device security scan.",
      "Report the phishing SMS/WhatsApp message on Sanchar Saathi Chakshu.",
    ],
  },
};

let lastResult = null;
let lastInputText = "";

document.addEventListener("DOMContentLoaded", () => {
  loadExamples();
  setupForm();
  setupRescueSection();
});

async function loadExamples() {
  const container = document.getElementById("examples-container");
  try {
    const resp = await fetch("/api/examples");
    if (!resp.ok) return;
    const items = await resp.json();
    container.textContent = "";
    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "example-chip";
      btn.textContent = item.label;
      btn.addEventListener("click", () => {
        document.getElementById("message-input").value = item.text;
        document.getElementById("channel-select").value = item.channel;
        document.getElementById("sender-input").value = item.sender || "";
        document.getElementById("form-error").classList.add("hidden");
        document.getElementById("message-input").focus();
      });
      container.appendChild(btn);
    });
  } catch {
    // Examples optional if offline
  }
}

function setupForm() {
  const form = document.getElementById("analyze-form");
  const clearBtn = document.getElementById("clear-btn");
  const jumpRescueBtn = document.getElementById("jump-rescue-btn");
  const analyzeAnotherBtn = document.getElementById("analyze-another-btn");
  const copyAnalysisBtn = document.getElementById("copy-analysis-btn");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = document.getElementById("message-input").value.trim();
    const channel = document.getElementById("channel-select").value;
    const sender = document.getElementById("sender-input").value.trim();
    const errBox = document.getElementById("form-error");

    if (!text) {
      errBox.textContent = "Please paste a message or type what the caller said before checking.";
      errBox.classList.remove("hidden");
      return;
    }
    errBox.classList.add("hidden");

    const submitBtn = document.getElementById("submit-btn");
    submitBtn.disabled = true;
    submitBtn.textContent = "Checking...";

    const allowUrlhaus = Boolean(document.getElementById("consent-urlhaus")?.checked);
    const allowGemini = Boolean(document.getElementById("consent-gemini")?.checked);

    try {
      const resp = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          channel,
          sender: sender || null,
          allow_url_reputation: allowUrlhaus,
          allow_external_ai: allowGemini,
        }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.detail || `Request failed (${resp.status})`);
      }
      const data = await resp.json();
      lastResult = data;
      lastInputText = text;
      renderResult(data, text);
    } catch (err) {
      errBox.textContent = err.message || "Could not reach PAUSE backend. Please try again.";
      errBox.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Check this now";
    }
  });

  clearBtn.addEventListener("click", () => {
    document.getElementById("message-input").value = "";
    document.getElementById("sender-input").value = "";
    document.getElementById("form-error").classList.add("hidden");
    document.getElementById("result-section").classList.add("hidden");
  });

  jumpRescueBtn.addEventListener("click", () => {
    document.getElementById("rescue-section").scrollIntoView({ behavior: "smooth" });
  });

  analyzeAnotherBtn.addEventListener("click", () => {
    document.getElementById("message-input").value = "";
    document.getElementById("sender-input").value = "";
    document.getElementById("result-section").classList.add("hidden");
    document.getElementById("checker-section").scrollIntoView({ behavior: "smooth" });
    document.getElementById("message-input").focus();
  });

  copyAnalysisBtn.addEventListener("click", async () => {
    if (!lastResult) return;
    const lines = [
      `PAUSE Analysis Verdict: ${VERDICT_DISPLAY[lastResult.verdict] || lastResult.verdict}`,
      `Headline: ${lastResult.headline}`,
      `Category: ${SCAM_TYPE_DISPLAY[lastResult.scam_type] || lastResult.scam_type}`,
      `Summary: ${lastResult.summary}`,
      `Recommended Action: ${lastResult.safe_action.headline}`,
      ...lastResult.safe_action.steps.map((s) => `- ${s}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      const st = document.getElementById("copy-status");
      st.textContent = "Copied!";
      setTimeout(() => { st.textContent = ""; }, 2500);
    } catch {
      // Clipboard blocked
    }
  });
}

function renderResult(data, rawText) {
  const section = document.getElementById("result-section");
  const banner = document.getElementById("verdict-banner");
  banner.className = `verdict-banner verdict-${data.verdict}`;

  document.getElementById("verdict-badge").textContent = VERDICT_DISPLAY[data.verdict] || data.verdict;
  document.getElementById("confidence-badge").textContent = `Confidence: ${data.confidence}`;
  document.getElementById("mode-badge").textContent = `Engine: ${data.analysis_mode}`;

  document.getElementById("result-headline").textContent = data.headline;
  document.getElementById("result-summary").textContent = data.summary;
  const dnpEl = document.getElementById("result-does-not-prove");
  if (dnpEl) {
    dnpEl.textContent = data.what_this_does_not_prove || "";
  }
  document.getElementById("scam-type-label").textContent = SCAM_TYPE_DISPLAY[data.scam_type] || data.scam_type;
  document.getElementById("stage-label").textContent = data.stage;

  renderHighlightedMessage(document.getElementById("highlighted-text"), rawText, data.evidence_phrases || []);

  const tacticsList = document.getElementById("tactics-list");
  tacticsList.textContent = "";
  if (!data.tactics || data.tactics.length === 0) {
    const empty = document.createElement("div");
    empty.className = "tactic-item";
    empty.textContent = "No specific manipulation tactic phrases matched our rule list.";
    tacticsList.appendChild(empty);
  } else {
    data.tactics.forEach((t) => {
      const card = document.createElement("div");
      card.className = "tactic-item";

      const head = document.createElement("div");
      head.className = "tactic-header";
      const nameSpan = document.createElement("span");
      nameSpan.className = "tactic-name";
      nameSpan.textContent = t.label;
      const sevSpan = document.createElement("span");
      sevSpan.className = "badge";
      sevSpan.textContent = `${t.severity} risk`;
      head.appendChild(nameSpan);
      head.appendChild(sevSpan);

      const phraseEl = document.createElement("div");
      phraseEl.className = "tactic-phrase";
      phraseEl.textContent = `Matched: "${t.matched_phrase}"`;

      const descEl = document.createElement("p");
      descEl.className = "tactic-desc";
      descEl.textContent = t.explanation;

      card.appendChild(head);
      card.appendChild(phraseEl);
      card.appendChild(descEl);
      tacticsList.appendChild(card);
    });
  }

  const urlIntelWrap = document.getElementById("url-intel-wrapper");
  const urlIntelList = document.getElementById("url-intel-list");
  if (urlIntelWrap && urlIntelList) {
    urlIntelList.textContent = "";
    const items = Array.isArray(data.url_intelligence) ? data.url_intelligence : [];
    if (items.length === 0) {
      urlIntelWrap.classList.add("hidden");
    } else {
      items.forEach((u) => {
        const card = document.createElement("div");
        card.className = u.match_status === "match_found" ? "tactic-item urlhaus-match" : "tactic-item";

        const head = document.createElement("div");
        head.className = "tactic-header";
        const title = document.createElement("span");
        title.className = "tactic-name";
        title.textContent =
          u.match_status === "match_found"
            ? "URLhaus: MATCH FOUND"
            : u.match_status === "not_found"
              ? "URLhaus: Not found"
              : "URLhaus: Lookup unavailable";
        const srcBadge = document.createElement("span");
        srcBadge.className = "badge";
        srcBadge.textContent = `Source: ${u.source || "URLhaus"}`;
        head.appendChild(title);
        head.appendChild(srcBadge);

        const urlLine = document.createElement("div");
        urlLine.className = "tactic-phrase";
        urlLine.textContent = u.url;

        const msg = document.createElement("p");
        msg.className = "tactic-desc";
        msg.textContent = u.message;

        card.appendChild(head);
        card.appendChild(urlLine);
        card.appendChild(msg);

        const metaParts = [];
        if (u.hostname) metaParts.push(`Host: ${u.hostname}`);
        if (u.threat_type) metaParts.push(`Threat: ${u.threat_type}`);
        if (u.url_status) metaParts.push(`Status: ${u.url_status}`);
        if (u.date_added) metaParts.push(`Added: ${u.date_added}`);
        if (Array.isArray(u.tags) && u.tags.length > 0) metaParts.push(`Tags: ${u.tags.join(", ")}`);
        if (metaParts.length > 0) {
          const metaEl = document.createElement("p");
          metaEl.className = "tactic-desc";
          metaEl.style.marginTop = "4px";
          metaEl.textContent = metaParts.join(" · ");
          card.appendChild(metaEl);
        }

        urlIntelList.appendChild(card);
      });
      urlIntelWrap.classList.remove("hidden");
    }
  }

  document.getElementById("safe-action-headline").textContent = data.safe_action.headline;
  const safeUl = document.getElementById("safe-steps-list");
  safeUl.textContent = "";
  data.safe_action.steps.forEach((step) => {
    const li = document.createElement("li");
    li.textContent = step;
    safeUl.appendChild(li);
  });

  const doNotUl = document.getElementById("do-not-list");
  doNotUl.textContent = "";
  data.do_not.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    doNotUl.appendChild(li);
  });

  const waBtn = document.getElementById("whatsapp-share-btn");
  waBtn.href = data.whatsapp_share_url;

  section.classList.remove("hidden");
  section.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function renderHighlightedMessage(container, text, phrases) {
  container.textContent = "";
  const validPhrases = phrases.filter((p) => p && text.includes(p));
  if (validPhrases.length === 0) {
    container.textContent = text;
    return;
  }

  // Find non-overlapping ranges safely using indexOf
  const ranges = [];
  validPhrases.forEach((p) => {
    let idx = text.indexOf(p);
    while (idx !== -1) {
      ranges.push({ start: idx, end: idx + p.length });
      idx = text.indexOf(p, idx + p.length);
    }
  });
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);

  const merged = [];
  for (const r of ranges) {
    if (merged.length === 0 || r.start >= merged[merged.length - 1].end) {
      merged.push(r);
    }
  }

  let cursor = 0;
  for (const r of merged) {
    if (r.start > cursor) {
      container.appendChild(document.createTextNode(text.slice(cursor, r.start)));
    }
    const mark = document.createElement("mark");
    mark.className = "phrase-mark";
    mark.textContent = text.slice(r.start, r.end);
    container.appendChild(mark);
    cursor = r.end;
  }
  if (cursor < text.length) {
    container.appendChild(document.createTextNode(text.slice(cursor)));
  }
}

function setupRescueSection() {
  const tabs = document.querySelectorAll(".incident-tab");
  const selectIncident = (key) => {
    tabs.forEach((t) => t.classList.toggle("active", t.dataset.incident === key));
    const guide = INCIDENT_GUIDES[key] || INCIDENT_GUIDES.money_transferred;
    document.getElementById("incident-title").textContent = guide.title;
    const ol = document.getElementById("incident-steps-list");
    ol.textContent = "";
    guide.steps.forEach((step) => {
      const li = document.createElement("li");
      li.textContent = step;
      ol.appendChild(li);
    });
  };

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => selectIncident(tab.dataset.incident));
  });
  selectIncident("money_transferred");

  const genBtn = document.getElementById("generate-summary-btn");
  const copySummaryBtn = document.getElementById("copy-summary-btn");
  const outputBox = document.getElementById("rescue-summary-output");

  genBtn.addEventListener("click", () => {
    const dt = document.getElementById("rescue-date").value.trim() || "Not specified";
    const amt = document.getElementById("rescue-amount").value.trim() || "Not specified";
    const upi = document.getElementById("rescue-upi").value.trim() || "Not provided";
    const phone = document.getElementById("rescue-phone").value.trim() || "Not provided";
    const details = document.getElementById("rescue-details").value.trim() || "Not specified";

    const reportText = [
      "CYBER FRAUD COMPLAINT SUMMARY (Generated locally in browser)",
      "----------------------------------------------------------",
      `Date & Time: ${dt}`,
      `Approximate Amount: ${amt}`,
      `UPI ID / Account / Ref: ${upi}`,
      `Suspect Phone / Link: ${phone}`,
      `What Happened: ${details}`,
      "",
      "Next steps: Call 1930 immediately or submit at https://cybercrime.gov.in",
    ].join("\n");

    outputBox.textContent = reportText;
    outputBox.classList.remove("hidden");
    copySummaryBtn.classList.remove("hidden");
  });

  copySummaryBtn.addEventListener("click", async () => {
    const text = outputBox.textContent;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      const st = document.getElementById("rescue-copy-status");
      st.textContent = "Summary copied!";
      setTimeout(() => { st.textContent = ""; }, 2500);
    } catch {
      // Clipboard blocked
    }
  });
}
