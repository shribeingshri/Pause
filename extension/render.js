/**
 * PAUSE — Shared inline verdict card renderer used by BOTH the extension popup
 * and the in-page Shadow DOM card.
 *
 * Security & Accessibility:
 * - Builds ALL UI using document.createElement and textContent only (zero innerHTML).
 * - Grade-6 plain English, icon + text + color (never color alone), >= 44px buttons,
 *   visible focus rings, aria-expanded toggles, and prefers-reduced-motion support.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseRender = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERDICT_CONFIG = {
    likely_scam: {
      badge: "HIGH RISK",
      icon: "!",
      defaultHeadline: "This message may be a scam.",
      className: "verdict-high",
    },
    be_careful: {
      badge: "BE CAREFUL",
      icon: "!",
      defaultHeadline: "Be careful with this message.",
      className: "verdict-warn",
    },
    looks_ok: {
      badge: "NO STRONG SCAM SIGNALS FOUND",
      icon: "\u2713",
      defaultHeadline: "No strong scam signals found. Verify unexpected requests directly.",
      className: "verdict-ok",
    },
    not_sure: {
      badge: "NOT SURE",
      icon: "?",
      defaultHeadline: "Not sure. Check directly first.",
      className: "verdict-unsure",
    },
  };

  const RESCUE_CHECKLIST = [
    "Call 1930 immediately (India cybercrime helpline) to help freeze stolen money.",
    "Report the fraud at cybercrime.gov.in as soon as possible.",
    "Call your bank right away using the number on the back of your card or official app.",
    "Change your bank PINs, UPI PIN, and passwords immediately.",
    "Remove any remote-access app (such as AnyDesk, TeamViewer, or QuickSupport).",
    "Report the scammer's phone number or message on Chakshu in Sanchar Saathi (sancharsaathi.gov.in).",
  ];

  const CLAIMS_BY_TACTIC = {
    fear_threat_arrest: {
      claim: "Claims you face arrest, a warrant, or an instant account freeze.",
      reality: "Real police, CBI, and courts never arrest people or take money on video calls.",
    },
    authority_impersonation: {
      claim: "Claims to be police, CBI, RBI, TRAI, or a bank officer.",
      reality: "Anyone can type an official name. Always check using an official app or number you already trust.",
    },
    credential_request: {
      claim: "Asks you to share or enter your OTP, PIN, CVV, or password.",
      reality: "Real banks and support teams never ask for your OTP, ATM PIN, or UPI PIN.",
    },
    install_remote_app: {
      claim: "Asks you to install a screen-share or remote-control app.",
      reality: "Screen-share apps let a stranger see your OTPs and control your phone.",
    },
    urgency_deadline: {
      claim: "Tells you to act within minutes or hours before something bad happens.",
      reality: "Scammers rush you so you do not have time to stop and check.",
    },
    secrecy_isolation: {
      claim: "Tells you not to tell family or friends.",
      reality: "Real officials never ask you to hide a call or message from your family.",
    },
    stay_on_line: {
      claim: "Tells you not to hang up or leave your camera.",
      reality: "They want to keep you talking so you cannot call someone you trust.",
    },
    unusual_payment: {
      claim: "Asks for payment via gift cards or a 'verification account'.",
      reality: "No government office or bank asks you to send money to prove you are innocent.",
    },
    upfront_fee: {
      claim: "Asks for a small fee or deposit before giving a prize, loan, job, or parcel.",
      reality: "Legitimate employers, banks, and prize draws do not ask you to pay first.",
    },
    too_good_reward: {
      claim: "Promises big cash prizes, cashback, or guaranteed fast profits.",
      reality: "Offers that sound too good to be true are almost always traps.",
    },
    emotional_family_emergency: {
      claim: "Claims a relative or friend is hurt and needs urgent money from a new number.",
      reality: "Always call the person's old saved number first to verify it is really them.",
    },
    link_or_download: {
      claim: "Pushes an unfamiliar web link to click right away.",
      reality: "Lookalike links steal logins and card details. Open the real app directly instead.",
    },
  };

  function buildClaimsVsReality(raw, verdictKey) {
    const tactics = Array.isArray(raw && raw.tactics) ? raw.tactics : [];
    const items = [];
    for (let i = 0; i < tactics.length && items.length < 3; i += 1) {
      const t = tactics[i];
      if (t && t.id && CLAIMS_BY_TACTIC[t.id]) {
        items.push(CLAIMS_BY_TACTIC[t.id]);
      }
    }
    if (items.length === 0) {
      if (verdictKey === "looks_ok") {
        items.push({
          claim: "No pressure or credential request was spotted here.",
          reality: "Even normal-looking messages can be followed by a fake call—never share OTPs or PINs.",
        });
      } else {
        items.push({
          claim: "An unexpected message asks you to trust it quickly.",
          reality: "Check directly through an official app, website, or saved number before acting.",
        });
      }
    }
    return items;
  }

  function adaptBackendResponse(raw, analyzedText) {
    if (!raw || typeof raw !== "object") {
      return {
        verdictKey: "not_sure",
        badge: VERDICT_CONFIG.not_sure.badge,
        icon: VERDICT_CONFIG.not_sure.icon,
        headline: VERDICT_CONFIG.not_sure.defaultHeadline,
        className: VERDICT_CONFIG.not_sure.className,
        tactics: [],
        allTactics: [],
        noTacticsMessage: "Could not read a clear result. Check with the sender directly.",
        safeAction: "Do not share codes or send money until you check another way.",
        claimsVsReality: buildClaimsVsReality(null, "not_sure"),
        doNotList: ["Do not share OTPs, PINs, or passwords.", "Do not send money until you verify."],
        trustMessage: "Hi, I got a message I am not sure about. Can you help me check it?",
        whatsappShareUrl: "https://wa.me/?text=Hi%2C%20I%20got%20a%20message%20I%20am%20not%20sure%20about.%20Can%20you%20help%20me%20check%20it%3F",
        uncertaintyNote: "PAUSE is not 100% certain. Always double-check using a number or app you already trust.",
      };
    }

    const rawVerdict = typeof raw.verdict === "string" ? raw.verdict : "not_sure";
    const verdictKey = VERDICT_CONFIG[rawVerdict] ? rawVerdict : "not_sure";
    const cfg = VERDICT_CONFIG[verdictKey];
    const sourceText = typeof analyzedText === "string" ? analyzedText : "";

    const rawTactics = Array.isArray(raw.tactics) ? raw.tactics : [];
    const allTactics = [];
    for (let i = 0; i < rawTactics.length; i += 1) {
      const t = rawTactics[i];
      if (!t || typeof t !== "object") continue;
      const phrase = typeof t.matched_phrase === "string" ? t.matched_phrase : "";
      const verifiedQuote =
        phrase && (!sourceText || sourceText.includes(phrase)) ? phrase : "";
      allTactics.push({
        id: typeof t.id === "string" ? t.id : "",
        label: typeof t.label === "string" && t.label.trim() ? t.label.trim() : "Warning sign",
        quote: verifiedQuote,
        explanation: typeof t.explanation === "string" ? t.explanation.trim() : "",
      });
    }

    let safeAction = "Check directly using a trusted app or phone number.";
    if (raw.safe_action && typeof raw.safe_action === "object") {
      const steps = Array.isArray(raw.safe_action.steps) ? raw.safe_action.steps : [];
      if (steps.length > 0 && typeof steps[0] === "string" && steps[0].trim()) {
        safeAction = steps[0].trim();
      } else if (typeof raw.safe_action.headline === "string" && raw.safe_action.headline.trim()) {
        safeAction = raw.safe_action.headline.trim();
      }
    }

    const headline =
      typeof raw.headline === "string" && raw.headline.trim()
        ? raw.headline.trim()
        : cfg.defaultHeadline;

    const doNotList = Array.isArray(raw.do_not)
      ? raw.do_not.filter((item) => typeof item === "string" && item.trim()).map((s) => s.trim())
      : [];

    const trustMessage =
      typeof raw.check_with_someone_message === "string" && raw.check_with_someone_message.trim()
        ? raw.check_with_someone_message.trim()
        : "Hi, I got this message and want a second opinion before I reply or pay. Can you help me check it?";

    const whatsappShareUrl =
      typeof raw.whatsapp_share_url === "string" && raw.whatsapp_share_url.startsWith("https://wa.me/")
        ? raw.whatsapp_share_url
        : `https://wa.me/?text=${encodeURIComponent(trustMessage)}`;

    return {
      verdictKey,
      badge: cfg.badge,
      icon: cfg.icon,
      headline,
      className: cfg.className,
      tactics: allTactics.slice(0, 2),
      allTactics,
      noTacticsMessage:
        allTactics.length === 0 ? "No specific scam trick was found in this text." : "",
      safeAction,
      claimsVsReality: buildClaimsVsReality(raw, verdictKey),
      doNotList,
      trustMessage,
      whatsappShareUrl,
      urlIntelligence: Array.isArray(raw.url_intelligence) ? raw.url_intelligence : [],
      uncertaintyNote:
        "PAUSE uses rules and AI models, which can sometimes make mistakes. Never share OTPs or PINs even if a message looks safe.",
    };
  }

  function getCardStyles() {
    return `
      .pause-card-inner {
        color: #162238;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
        font-size: 14px;
        line-height: 1.45;
      }
      .pause-banner {
        border-radius: 10px;
        border-left: 5px solid;
        padding: 12px;
        margin-bottom: 12px;
      }
      .verdict-high {
        background: #fef2f2;
        border-color: #dc2626;
        color: #7f1d1d;
      }
      .verdict-warn {
        background: #fffbeb;
        border-color: #d97706;
        color: #78350f;
      }
      .verdict-ok {
        background: #ecfdf5;
        border-color: #059669;
        color: #064e3b;
      }
      .verdict-unsure {
        background: #f1f5f9;
        border-color: #475569;
        color: #1e293b;
      }
      .pause-verdict-row {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 800;
        font-size: 14px;
        margin-bottom: 4px;
      }
      .pause-icon {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border-radius: 999px;
        background: rgba(15, 29, 58, 0.14);
        font-weight: 900;
        flex-shrink: 0;
      }
      .pause-headline {
        margin: 0;
        font-size: 15px;
        font-weight: 700;
      }
      .pause-section-title {
        margin: 10px 0 6px;
        font-size: 13px;
        font-weight: 700;
        color: #0f1d3a;
      }
      .pause-tactics,
      .pause-list {
        margin: 0;
        padding-left: 18px;
      }
      .pause-tactics li,
      .pause-list li {
        margin-bottom: 7px;
      }
      .pause-quote {
        display: block;
        margin-top: 3px;
        background: #fef3c7;
        color: #78350f;
        padding: 3px 7px;
        border-radius: 5px;
        font-weight: 600;
        font-size: 13px;
        word-break: break-word;
      }
      .pause-safe {
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 10px;
        margin-top: 4px;
        font-size: 13.5px;
        font-weight: 600;
      }
      .pause-actions {
        margin-top: 12px;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .pause-btn {
        min-height: 44px;
        padding: 8px 14px;
        border-radius: 8px;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 700;
        cursor: pointer;
        border: 1.5px solid #0f1d3a;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        text-decoration: none;
      }
      .pause-btn-primary {
        background: #0f1d3a;
        color: #ffffff;
        flex: 1;
      }
      .pause-btn-secondary {
        background: #ffffff;
        color: #0f1d3a;
      }
      .pause-btn-whatsapp {
        background: #15803d;
        border-color: #15803d;
        color: #ffffff;
        width: 100%;
      }
      .pause-btn-rescue {
        background: #fff5f5;
        border-color: #fecaca;
        color: #991b1b;
        width: 100%;
        justify-content: space-between;
      }
      .pause-details {
        margin-top: 12px;
        padding-top: 10px;
        border-top: 1px solid #cbd5e1;
      }
      .pause-claim-card {
        background: #f8fafc;
        border: 1px solid #dce3ee;
        border-radius: 8px;
        padding: 8px 10px;
        margin-bottom: 6px;
        font-size: 13px;
      }
      .pause-trust-box {
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        padding: 10px;
        font-size: 13px;
        margin-bottom: 8px;
        word-break: break-word;
      }
      .pause-note {
        margin: 10px 0;
        font-size: 12.5px;
        color: #475569;
      }
      .pause-rescue-box {
        margin-top: 8px;
        background: #fff5f5;
        border: 1px solid #fecaca;
        border-radius: 8px;
        padding: 10px 12px;
        font-size: 13px;
        color: #7f1d1d;
      }
      .pause-muted {
        color: #475569;
        font-size: 13px;
        margin: 0;
      }
      .pause-hidden {
        display: none !important;
      }
      .pause-btn:focus-visible {
        outline: 3px solid #2563eb;
        outline-offset: 2px;
      }
      @media (prefers-reduced-motion: reduce) {
        .pause-btn {
          transition: none !important;
        }
      }
    `;
  }

  function renderVerdictCard(doc, rawResponse, analyzedText, options) {
    const targetDoc = doc || document;
    const opts = options || {};
    const adapted = adaptBackendResponse(rawResponse, analyzedText);

    const container = targetDoc.createElement("div");
    container.className = "pause-card-inner";

    // 1. Verdict banner (icon + text + color)
    const banner = targetDoc.createElement("div");
    banner.className = `pause-banner ${adapted.className}`;

    const row = targetDoc.createElement("div");
    row.className = "pause-verdict-row";
    const iconEl = targetDoc.createElement("span");
    iconEl.className = "pause-icon";
    iconEl.setAttribute("aria-hidden", "true");
    iconEl.textContent = adapted.icon;
    const badgeEl = targetDoc.createElement("span");
    badgeEl.textContent = adapted.badge;
    row.appendChild(iconEl);
    row.appendChild(badgeEl);

    const headlineEl = targetDoc.createElement("p");
    headlineEl.className = "pause-headline";
    headlineEl.textContent = adapted.headline;

    banner.appendChild(row);
    banner.appendChild(headlineEl);
    container.appendChild(banner);

    // 2. Top 2 tactics with exact quoted words
    const whyTitle = targetDoc.createElement("div");
    whyTitle.className = "pause-section-title";
    whyTitle.textContent = "Why we flagged it:";
    container.appendChild(whyTitle);

    if (adapted.tactics.length > 0) {
      const ul = targetDoc.createElement("ul");
      ul.className = "pause-tactics";
      adapted.tactics.forEach((t) => {
        const li = targetDoc.createElement("li");
        const name = targetDoc.createElement("strong");
        name.textContent = t.label;
        li.appendChild(name);
        if (t.quote) {
          const q = targetDoc.createElement("span");
          q.className = "pause-quote";
          q.textContent = `"${t.quote}"`;
          li.appendChild(q);
        }
        ul.appendChild(li);
      });
      container.appendChild(ul);
    } else {
      const noT = targetDoc.createElement("p");
      noT.className = "pause-muted";
      noT.textContent = adapted.noTacticsMessage;
      container.appendChild(noT);
    }

    // 3. One safe action
    const doTitle = targetDoc.createElement("div");
    doTitle.className = "pause-section-title";
    doTitle.textContent = "What you should do:";
    container.appendChild(doTitle);

    const safeBox = targetDoc.createElement("div");
    safeBox.className = "pause-safe";
    safeBox.textContent = adapted.safeAction;
    container.appendChild(safeBox);

    // 3b. URLhaus Threat Intelligence summary (when URLs were checked)
    if (Array.isArray(adapted.urlIntelligence) && adapted.urlIntelligence.length > 0) {
      const tiTitle = targetDoc.createElement("div");
      tiTitle.className = "pause-section-title";
      tiTitle.textContent = "Threat Intelligence (URLhaus):";
      container.appendChild(tiTitle);

      adapted.urlIntelligence.slice(0, 3).forEach((u) => {
        const tiBox = targetDoc.createElement("div");
        tiBox.className = u.match_status === "match_found" ? "pause-rescue-box" : "pause-claim-card";
        const heading = targetDoc.createElement("strong");
        heading.textContent =
          u.match_status === "match_found"
            ? "URLhaus: MATCH FOUND — "
            : u.match_status === "not_found"
              ? "URLhaus: Not found — "
              : "URLhaus: Unavailable — ";
        tiBox.appendChild(heading);
        tiBox.appendChild(targetDoc.createTextNode(u.message || "URL not found in URLhaus database."));

        const meta = targetDoc.createElement("div");
        meta.className = "pause-muted";
        meta.style.marginTop = "3px";
        const bits = [`Host: ${u.hostname || u.url}`];
        if (u.threat_type) bits.push(`Threat: ${u.threat_type}`);
        if (u.url_status) bits.push(`Status: ${u.url_status}`);
        bits.push(`Source: ${u.source || "URLhaus"}`);
        meta.textContent = bits.join(" · ");
        tiBox.appendChild(meta);
        container.appendChild(tiBox);
      });
    }

    // 4. Show more toggle + secondary action (Check another / Close)
    const detailsPanel = targetDoc.createElement("div");
    detailsPanel.className = "pause-details pause-hidden";

    const actions = targetDoc.createElement("div");
    actions.className = "pause-actions";

    const showMoreBtn = targetDoc.createElement("button");
    showMoreBtn.type = "button";
    showMoreBtn.className = "pause-btn pause-btn-primary pause-show-more-btn";
    showMoreBtn.setAttribute("aria-expanded", "false");
    showMoreBtn.textContent = "Show more";
    showMoreBtn.addEventListener("click", () => {
      const expanded = showMoreBtn.getAttribute("aria-expanded") === "true";
      const next = !expanded;
      showMoreBtn.setAttribute("aria-expanded", next ? "true" : "false");
      showMoreBtn.textContent = next ? "Show less" : "Show more";
      detailsPanel.classList.toggle("pause-hidden", !next);
    });
    actions.appendChild(showMoreBtn);

    if (typeof opts.onSecondaryAction === "function" && opts.secondaryLabel) {
      const secBtn = targetDoc.createElement("button");
      secBtn.type = "button";
      secBtn.className = "pause-btn pause-btn-secondary pause-secondary-btn";
      secBtn.textContent = opts.secondaryLabel;
      secBtn.addEventListener("click", opts.onSecondaryAction);
      actions.appendChild(secBtn);
    }

    container.appendChild(actions);

    // --- Expandable "Show more" details panel ---
    // (a) All tactics
    if (adapted.allTactics.length > 0) {
      const allTitle = targetDoc.createElement("div");
      allTitle.className = "pause-section-title";
      allTitle.textContent = "All signs found:";
      detailsPanel.appendChild(allTitle);

      const allUl = targetDoc.createElement("ul");
      allUl.className = "pause-tactics";
      adapted.allTactics.forEach((t) => {
        const li = targetDoc.createElement("li");
        const st = targetDoc.createElement("strong");
        st.textContent = t.label;
        li.appendChild(st);
        if (t.quote) {
          const q = targetDoc.createElement("span");
          q.className = "pause-quote";
          q.textContent = `"${t.quote}"`;
          li.appendChild(q);
        }
        if (t.explanation) {
          const exp = targetDoc.createElement("div");
          exp.className = "pause-muted";
          exp.textContent = t.explanation;
          li.appendChild(exp);
        }
        allUl.appendChild(li);
      });
      detailsPanel.appendChild(allUl);
    }

    // (b) Claims vs reality
    const cvrTitle = targetDoc.createElement("div");
    cvrTitle.className = "pause-section-title";
    cvrTitle.textContent = "Claims vs reality:";
    detailsPanel.appendChild(cvrTitle);

    adapted.claimsVsReality.forEach((pair) => {
      const box = targetDoc.createElement("div");
      box.className = "pause-claim-card";
      const cLine = targetDoc.createElement("div");
      const cLbl = targetDoc.createElement("strong");
      cLbl.textContent = "Claim: ";
      cLine.appendChild(cLbl);
      cLine.appendChild(targetDoc.createTextNode(pair.claim));

      const rLine = targetDoc.createElement("div");
      rLine.style.marginTop = "3px";
      const rLbl = targetDoc.createElement("strong");
      rLbl.textContent = "Reality: ";
      rLine.appendChild(rLbl);
      rLine.appendChild(targetDoc.createTextNode(pair.reality));

      box.appendChild(cLine);
      box.appendChild(rLine);
      detailsPanel.appendChild(box);
    });

    // (c) Do not list
    if (adapted.doNotList.length > 0) {
      const dnTitle = targetDoc.createElement("div");
      dnTitle.className = "pause-section-title";
      dnTitle.textContent = "Do not do this:";
      detailsPanel.appendChild(dnTitle);

      const dnUl = targetDoc.createElement("ul");
      dnUl.className = "pause-list";
      adapted.doNotList.forEach((item) => {
        const li = targetDoc.createElement("li");
        li.textContent = item;
        dnUl.appendChild(li);
      });
      detailsPanel.appendChild(dnUl);
    }

    // (d) Ask someone you trust + Copy message + WhatsApp share
    const trustTitle = targetDoc.createElement("div");
    trustTitle.className = "pause-section-title";
    trustTitle.textContent = "Ask someone you trust:";
    detailsPanel.appendChild(trustTitle);

    const trustBox = targetDoc.createElement("div");
    trustBox.className = "pause-trust-box";
    trustBox.textContent = adapted.trustMessage;
    detailsPanel.appendChild(trustBox);

    const trustActions = targetDoc.createElement("div");
    trustActions.className = "pause-actions";
    trustActions.style.marginTop = "6px";

    const copyBtn = targetDoc.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "pause-btn pause-btn-secondary pause-copy-btn";
    copyBtn.textContent = "Copy message";
    copyBtn.addEventListener("click", async () => {
      try {
        const nav = (targetDoc.defaultView && targetDoc.defaultView.navigator) || globalThis.navigator;
        if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
          await nav.clipboard.writeText(adapted.trustMessage);
          copyBtn.textContent = "Copied!";
          setTimeout(() => {
            copyBtn.textContent = "Copy message";
          }, 2000);
        }
      } catch {
        copyBtn.textContent = "Copy manually above";
      }
    });

    const waLink = targetDoc.createElement("a");
    waLink.className = "pause-btn pause-btn-whatsapp";
    waLink.href = adapted.whatsappShareUrl;
    waLink.target = "_blank";
    waLink.rel = "noopener noreferrer";
    waLink.textContent = "Share on WhatsApp";

    trustActions.appendChild(copyBtn);
    trustActions.appendChild(waLink);
    detailsPanel.appendChild(trustActions);

    // (e) Uncertainty note
    const note = targetDoc.createElement("p");
    note.className = "pause-note";
    note.textContent = adapted.uncertaintyNote;
    detailsPanel.appendChild(note);

    // (f) Collapsed "I already paid or shared something" rescue checklist
    const rescueBtn = targetDoc.createElement("button");
    rescueBtn.type = "button";
    rescueBtn.className = "pause-btn pause-btn-rescue pause-rescue-toggle";
    rescueBtn.setAttribute("aria-expanded", "false");
    rescueBtn.textContent = "I already paid or shared something";

    const rescueBox = targetDoc.createElement("div");
    rescueBox.className = "pause-rescue-box pause-hidden";
    const rescueOl = targetDoc.createElement("ol");
    rescueOl.className = "pause-list";
    RESCUE_CHECKLIST.forEach((step) => {
      const li = targetDoc.createElement("li");
      li.textContent = step;
      rescueOl.appendChild(li);
    });
    rescueBox.appendChild(rescueOl);

    rescueBtn.addEventListener("click", () => {
      const open = rescueBtn.getAttribute("aria-expanded") === "true";
      const next = !open;
      rescueBtn.setAttribute("aria-expanded", next ? "true" : "false");
      rescueBox.classList.toggle("pause-hidden", !next);
    });

    detailsPanel.appendChild(rescueBtn);
    detailsPanel.appendChild(rescueBox);
    container.appendChild(detailsPanel);

    return container;
  }

  function renderErrorCard(doc, errorInfo, options) {
    const targetDoc = doc || document;
    const opts = options || {};
    const info = typeof errorInfo === "string" ? { error: errorInfo } : errorInfo || {};

    const container = targetDoc.createElement("div");
    container.className = "pause-card-inner";

    const banner = targetDoc.createElement("div");
    banner.className = "pause-banner verdict-unsure";

    const row = targetDoc.createElement("div");
    row.className = "pause-verdict-row";
    const icon = targetDoc.createElement("span");
    icon.className = "pause-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "?";
    const lbl = targetDoc.createElement("span");
    lbl.textContent = info.errorCode === "permission_required" ? "NEEDS PERMISSION" : "COULD NOT CHECK";
    row.appendChild(icon);
    row.appendChild(lbl);

    const msg = targetDoc.createElement("p");
    msg.className = "pause-headline";
    msg.textContent = info.error || "Could not check this message.";

    banner.appendChild(row);
    banner.appendChild(msg);
    container.appendChild(banner);

    const actions = targetDoc.createElement("div");
    actions.className = "pause-actions";

    if (info.errorCode === "permission_required" && typeof opts.onFixAccess === "function") {
      const fixBtn = targetDoc.createElement("button");
      fixBtn.type = "button";
      fixBtn.className = "pause-btn pause-btn-primary pause-fix-access-btn";
      fixBtn.textContent = opts.fixLabel || "Fix access";
      fixBtn.addEventListener("click", opts.onFixAccess);
      actions.appendChild(fixBtn);
    }

    if (typeof opts.onSecondaryAction === "function" && opts.secondaryLabel) {
      const secBtn = targetDoc.createElement("button");
      secBtn.type = "button";
      secBtn.className = "pause-btn pause-btn-secondary";
      secBtn.textContent = opts.secondaryLabel;
      secBtn.addEventListener("click", opts.onSecondaryAction);
      actions.appendChild(secBtn);
    }

    if (actions.childNodes.length > 0) {
      container.appendChild(actions);
    }

    return container;
  }

  return {
    VERDICT_CONFIG,
    RESCUE_CHECKLIST,
    adaptBackendResponse,
    buildClaimsVsReality,
    getCardStyles,
    renderVerdictCard,
    renderErrorCard,
  };
});
