/**
 * PAUSE — Shadow DOM in-page UI and FastAPI response adapter.
 *
 * Security & Accessibility:
 * - Isolated inside an open ShadowRoot (#pause-extension-shadow-host) so page CSS never leaks.
 * - Renders ALL page/API/user text via textContent only (zero innerHTML with untrusted text).
 * - Grade-6 reading level, >= 40px controls, aria-live announcements, Escape to close.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseUI = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const HOST_ID = "pause-extension-shadow-host";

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
      badge: "LOOKS OK",
      icon: "\u2713",
      defaultHeadline: "No obvious scam signs found.",
      className: "verdict-ok",
    },
    not_sure: {
      badge: "NOT SURE",
      icon: "?",
      defaultHeadline: "Not sure. Check directly first.",
      className: "verdict-unsure",
    },
  };

  function adaptBackendResponse(raw, analyzedText) {
    if (!raw || typeof raw !== "object") {
      return {
        verdictKey: "not_sure",
        badge: VERDICT_CONFIG.not_sure.badge,
        icon: VERDICT_CONFIG.not_sure.icon,
        headline: VERDICT_CONFIG.not_sure.defaultHeadline,
        className: VERDICT_CONFIG.not_sure.className,
        tactics: [],
        noTacticsMessage: "Could not read a clear result. Check with the sender directly.",
        safeAction: "Do not share codes or send money until you check another way.",
      };
    }

    const rawVerdict = typeof raw.verdict === "string" ? raw.verdict : "not_sure";
    const cfg = VERDICT_CONFIG[rawVerdict] || VERDICT_CONFIG.not_sure;
    const sourceText = typeof analyzedText === "string" ? analyzedText : "";

    const rawTactics = Array.isArray(raw.tactics) ? raw.tactics : [];
    const topTactics = [];
    for (let i = 0; i < rawTactics.length && topTactics.length < 2; i += 1) {
      const t = rawTactics[i];
      if (!t || typeof t !== "object") continue;
      const phrase = typeof t.matched_phrase === "string" ? t.matched_phrase : "";
      const verifiedQuote = phrase && sourceText && sourceText.includes(phrase) ? phrase : "";
      topTactics.push({
        label: typeof t.label === "string" && t.label.trim() ? t.label.trim() : "Warning sign",
        quote: verifiedQuote,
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

    return {
      verdictKey: VERDICT_CONFIG[rawVerdict] ? rawVerdict : "not_sure",
      badge: cfg.badge,
      icon: cfg.icon,
      headline,
      className: cfg.className,
      tactics: topTactics,
      noTacticsMessage:
        topTactics.length === 0 ? "No specific scam trick was found in this text." : "",
      safeAction,
    };
  }

  function buildStyles() {
    return `
      :host {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
        color: #162238;
        font-size: 14px;
        line-height: 1.45;
      }
      * {
        box-sizing: border-box;
      }
      .pause-card {
        position: fixed;
        z-index: 2147483647;
        width: 340px;
        max-width: calc(100vw - 24px);
        max-height: calc(100vh - 24px);
        overflow-y: auto;
        background: #ffffff;
        border: 2px solid #0f1d3a;
        border-radius: 14px;
        box-shadow: 0 12px 32px rgba(15, 29, 58, 0.24);
        color: #162238;
        transition: opacity 0.15s ease;
      }
      @media (prefers-reduced-motion: reduce) {
        .pause-card, .pause-btn, .pause-pill {
          transition: none !important;
        }
      }
      .pause-header {
        background: #0f1d3a;
        color: #ffffff;
        padding: 10px 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .pause-brand {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 800;
        font-size: 15px;
        letter-spacing: 0.5px;
      }
      .pause-mark {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 26px;
        height: 26px;
        border-radius: 6px;
        background: #ffffff;
        color: #0f1d3a;
        font-size: 13px;
        font-weight: 900;
      }
      .pause-close {
        min-width: 40px;
        min-height: 40px;
        border: 1px solid rgba(255, 255, 255, 0.35);
        border-radius: 8px;
        background: transparent;
        color: #ffffff;
        font-size: 18px;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .pause-close:hover {
        background: rgba(255, 255, 255, 0.18);
      }
      .pause-body {
        padding: 14px;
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
      .pause-tactics {
        margin: 0;
        padding-left: 18px;
      }
      .pause-tactics li {
        margin-bottom: 8px;
      }
      .pause-quote {
        display: block;
        margin-top: 2px;
        background: #fef3c7;
        color: #78350f;
        padding: 2px 6px;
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
        margin-top: 6px;
        font-size: 13.5px;
      }
      .pause-actions {
        margin-top: 12px;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .pause-btn {
        min-height: 40px;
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
      .pause-pill {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 2147483646;
        min-height: 42px;
        padding: 8px 16px;
        border-radius: 999px;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 800;
        cursor: pointer;
        border: 2px solid #0f1d3a;
        box-shadow: 0 6px 18px rgba(15, 29, 58, 0.22);
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      .pause-pill-off {
        background: #ffffff;
        color: #0f1d3a;
      }
      .pause-pill-on {
        background: #0f1d3a;
        color: #ffffff;
        border-color: #16a34a;
      }
      .pause-trigger {
        min-height: 40px;
        padding: 8px 14px;
        border-radius: 10px;
        border: 2px solid #0f1d3a;
        background: #0f1d3a;
        color: #ffffff;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 700;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(15, 29, 58, 0.16);
      }
      .pause-trigger-floating {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 2147483645;
      }
      button:focus-visible,
      a:focus-visible {
        outline: 3px solid #2563eb;
        outline-offset: 2px;
      }
      .pause-muted {
        color: #475569;
        font-size: 13px;
        margin: 0;
      }
    `;
  }

  function ensureShadowHost(doc) {
    const targetDoc = doc || document;
    let host = targetDoc.getElementById(HOST_ID);
    if (!host) {
      host = targetDoc.createElement("div");
      host.id = HOST_ID;
      (targetDoc.body || targetDoc.documentElement).appendChild(host);
    }
    let shadow = host.shadowRoot;
    if (!shadow) {
      shadow = host.attachShadow({ mode: "open" });
      const style = targetDoc.createElement("style");
      style.textContent = buildStyles();
      const rootContainer = targetDoc.createElement("div");
      rootContainer.className = "pause-root";
      shadow.appendChild(style);
      shadow.appendChild(rootContainer);
    }
    return {
      host,
      shadow,
      rootContainer: shadow.querySelector(".pause-root"),
    };
  }

  function positionCard(card, anchorRect, doc) {
    const win = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
    const vw = win && win.innerWidth ? win.innerWidth : 1024;
    const vh = win && win.innerHeight ? win.innerHeight : 768;

    if (!anchorRect || (anchorRect.top === 0 && anchorRect.left === 0 && anchorRect.width === 0)) {
      card.style.right = "18px";
      card.style.bottom = "72px";
      card.style.left = "auto";
      card.style.top = "auto";
      return;
    }

    const cardWidth = Math.min(340, vw - 24);
    let left = Math.min(anchorRect.right + 12, vw - cardWidth - 12);
    if (left < 12) left = 12;
    // If placing right overlaps the bubble badly on narrow screens, center near top/bottom
    if (anchorRect.right + cardWidth + 24 > vw) {
      left = Math.max(12, Math.min(anchorRect.left, vw - cardWidth - 12));
    }

    let top = Math.max(12, anchorRect.top);
    if (top + 360 > vh) {
      top = Math.max(12, vh - 380);
    }

    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
    card.style.right = "auto";
    card.style.bottom = "auto";
  }

  function createCardShell(doc, onClose) {
    const { rootContainer } = ensureShadowHost(doc);
    const existing = rootContainer.querySelector(".pause-card");
    if (existing) existing.remove();

    const card = doc.createElement("section");
    card.className = "pause-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "PAUSE scam check result");
    card.setAttribute("aria-live", "polite");

    const header = doc.createElement("div");
    header.className = "pause-header";

    const brand = doc.createElement("div");
    brand.className = "pause-brand";
    const mark = doc.createElement("span");
    mark.className = "pause-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "||";
    const name = doc.createElement("span");
    name.textContent = "PAUSE";
    brand.appendChild(mark);
    brand.appendChild(name);

    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "pause-close";
    closeBtn.setAttribute("aria-label", "Close PAUSE result");
    closeBtn.textContent = "\u00d7";

    const closeHandler = () => {
      card.remove();
      if (typeof onClose === "function") onClose();
    };
    closeBtn.addEventListener("click", closeHandler);

    card.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeHandler();
      }
    });

    header.appendChild(brand);
    header.appendChild(closeBtn);
    card.appendChild(header);

    const body = doc.createElement("div");
    body.className = "pause-body";
    card.appendChild(body);

    rootContainer.appendChild(card);
    return { card, body, closeBtn };
  }

  function showCheckingCard(doc, anchorRect) {
    const targetDoc = doc || document;
    const { card, body } = createCardShell(targetDoc);
    const p = targetDoc.createElement("p");
    p.className = "pause-headline";
    p.textContent = "Checking...";
    const sub = targetDoc.createElement("p");
    sub.className = "pause-muted";
    sub.style.marginTop = "6px";
    sub.textContent = "PAUSE is checking this message for scam tricks.";
    body.appendChild(p);
    body.appendChild(sub);
    positionCard(card, anchorRect, targetDoc);
    return card;
  }

  function showErrorCard(doc, message, options) {
    const targetDoc = doc || document;
    const opts = options || {};
    const { card, body, closeBtn } = createCardShell(targetDoc);

    const banner = targetDoc.createElement("div");
    banner.className = "pause-banner verdict-unsure";
    const row = targetDoc.createElement("div");
    row.className = "pause-verdict-row";
    const icon = targetDoc.createElement("span");
    icon.className = "pause-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = "?";
    const lbl = targetDoc.createElement("span");
    lbl.textContent = "COULD NOT CHECK";
    row.appendChild(icon);
    row.appendChild(lbl);

    const msg = targetDoc.createElement("p");
    msg.className = "pause-headline";
    msg.textContent = message;

    banner.appendChild(row);
    banner.appendChild(msg);
    body.appendChild(banner);

    if (typeof opts.onOpenSettings === "function") {
      const actions = targetDoc.createElement("div");
      actions.className = "pause-actions";
      const settingsBtn = targetDoc.createElement("button");
      settingsBtn.type = "button";
      settingsBtn.className = "pause-btn pause-btn-secondary";
      settingsBtn.textContent = "Open settings";
      settingsBtn.addEventListener("click", opts.onOpenSettings);
      actions.appendChild(settingsBtn);
      body.appendChild(actions);
    }

    positionCard(card, opts.anchorRect, targetDoc);
    closeBtn.focus();
    return card;
  }

  function showResultCard(doc, rawResponse, analyzedText, options) {
    const targetDoc = doc || document;
    const opts = options || {};
    const adapted = adaptBackendResponse(rawResponse, analyzedText);
    const { card, body, closeBtn } = createCardShell(targetDoc);

    // 1. Verdict banner + icon + label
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
    body.appendChild(banner);

    // 2. Why we flagged it (top 2 tactics + verified exact quotes)
    const whyTitle = targetDoc.createElement("div");
    whyTitle.className = "pause-section-title";
    whyTitle.textContent = "Why we flagged it:";
    body.appendChild(whyTitle);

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
      body.appendChild(ul);
    } else {
      const noT = targetDoc.createElement("p");
      noT.className = "pause-muted";
      noT.textContent = adapted.noTacticsMessage;
      body.appendChild(noT);
    }

    // 3. One clear safe action
    const doTitle = targetDoc.createElement("div");
    doTitle.className = "pause-section-title";
    doTitle.textContent = "What you should do:";
    body.appendChild(doTitle);

    const safeBox = targetDoc.createElement("div");
    safeBox.className = "pause-safe";
    safeBox.textContent = adapted.safeAction;
    body.appendChild(safeBox);

    // 4. Open full result + Close actions
    const actions = targetDoc.createElement("div");
    actions.className = "pause-actions";

    const fullBtn = targetDoc.createElement("button");
    fullBtn.type = "button";
    fullBtn.className = "pause-btn pause-btn-primary";
    fullBtn.textContent = "Open full result";
    fullBtn.addEventListener("click", () => {
      if (typeof opts.onOpenFullResult === "function") {
        opts.onOpenFullResult();
      }
    });

    const dismissBtn = targetDoc.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "pause-btn pause-btn-secondary";
    dismissBtn.textContent = "Close";
    dismissBtn.addEventListener("click", () => card.remove());

    actions.appendChild(fullBtn);
    actions.appendChild(dismissBtn);
    body.appendChild(actions);

    positionCard(card, opts.anchorRect, targetDoc);
    closeBtn.focus();
    return card;
  }

  function closeResultCard(doc) {
    const targetDoc = doc || document;
    const host = targetDoc.getElementById(HOST_ID);
    if (!host || !host.shadowRoot) return;
    const card = host.shadowRoot.querySelector(".pause-card");
    if (card) card.remove();
  }

  return {
    HOST_ID,
    VERDICT_CONFIG,
    adaptBackendResponse,
    ensureShadowHost,
    showCheckingCard,
    showErrorCard,
    showResultCard,
    closeResultCard,
  };
});
