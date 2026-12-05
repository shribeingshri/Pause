/**
 * PAUSE — Shadow DOM in-page wrapper powered by PauseRender.
 *
 * Security & Accessibility:
 * - Isolated inside #pause-extension-shadow-host so page CSS never leaks.
 * - Renders ALL page/API/user text via textContent only (delegated to PauseRender).
 * - >= 44px controls, aria-live="polite", Escape to close, Fix access on permission errors.
 */
(function (root, factory) {
  const api = factory(
    root.PauseRender || (typeof require === "function" ? require("./render.js") : null)
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseUI = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (pauseRender) {
  "use strict";

  const HOST_ID = "pause-extension-shadow-host";
  const GMAIL_DOCK_ID = "pause-gmail-dock";

  function getRenderer() {
    return pauseRender || globalThis.PauseRender;
  }

  function buildHostStyles() {
    const renderer = getRenderer();
    const shared = renderer ? renderer.getCardStyles() : "";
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
        width: 360px;
        max-width: calc(100vw - 24px);
        max-height: calc(100vh - 24px);
        overflow-y: auto;
        background: #ffffff;
        border: 2px solid #0f1d3a;
        border-radius: 14px;
        box-shadow: 0 12px 32px rgba(15, 29, 58, 0.24);
        color: #162238;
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
        flex-shrink: 0;
      }
      .pause-close {
        min-width: 44px;
        min-height: 44px;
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
      .pause-pill {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 2147483646;
        min-height: 44px;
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
      .pause-wa-dock {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 2147483646;
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
      }
      .pause-wa-dock .pause-pill {
        position: static;
      }
      .pause-gmail-dock {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 2147483645;
        width: 316px;
        max-width: calc(100vw - 24px);
        background: #ffffff;
        border: 2px solid #0f1d3a;
        border-radius: 14px;
        box-shadow: 0 10px 28px rgba(15, 29, 58, 0.2);
        overflow: hidden;
      }
      .pause-gmail-dock-compact {
        width: auto;
        border-radius: 999px;
      }
      .pause-dock-top {
        background: #0f1d3a;
        color: #ffffff;
        padding: 8px 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .pause-dock-toggle {
        min-height: 40px;
        padding: 4px 10px;
        border-radius: 999px;
        border: 1.5px solid rgba(255, 255, 255, 0.45);
        font-family: inherit;
        font-size: 12px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
      }
      .pause-dock-toggle-on {
        background: #15803d;
        color: #ffffff;
        border-color: #86efac;
      }
      .pause-dock-toggle-off {
        background: #334155;
        color: #f8fafc;
        border-color: #94a3b8;
      }
      .pause-dock-body {
        padding: 10px 12px;
      }
      .pause-dock-status {
        border-radius: 8px;
        border-left: 4px solid;
        padding: 8px 10px;
        margin-bottom: 8px;
      }
      .pause-dock-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .pause-dock-disclosure {
        margin: 8px 0 0;
        font-size: 11.5px;
        color: #475569;
        line-height: 1.35;
      }
      button:focus-visible,
      a:focus-visible {
        outline: 3px solid #2563eb;
        outline-offset: 2px;
      }
      ${shared}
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
      style.textContent = buildHostStyles();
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
      card.style.bottom = "74px";
      card.style.left = "auto";
      card.style.top = "auto";
      return;
    }

    const cardWidth = Math.min(360, vw - 24);
    let left = Math.min(anchorRect.right + 12, vw - cardWidth - 12);
    if (left < 12) left = 12;
    if (anchorRect.right + cardWidth + 24 > vw) {
      left = Math.max(12, Math.min(anchorRect.left, vw - cardWidth - 12));
    }

    let top = Math.max(12, anchorRect.top);
    if (top + 380 > vh) {
      top = Math.max(12, vh - 400);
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

  function showErrorCard(doc, messageOrInfo, options) {
    const targetDoc = doc || document;
    const opts = options || {};
    const renderer = getRenderer();
    const { card, body, closeBtn } = createCardShell(targetDoc);

    const errorObj =
      typeof messageOrInfo === "string"
        ? { error: messageOrInfo, errorCode: opts.errorCode || null }
        : messageOrInfo;

    const inner = renderer.renderErrorCard(targetDoc, errorObj, {
      onFixAccess: opts.onFixAccess || opts.onOpenSettings,
      fixLabel: "Fix access",
      secondaryLabel: "Close",
      onSecondaryAction: () => card.remove(),
    });
    body.appendChild(inner);

    positionCard(card, opts.anchorRect, targetDoc);
    closeBtn.focus();
    return card;
  }

  function showResultCard(doc, rawResponse, analyzedText, options) {
    const targetDoc = doc || document;
    const opts = options || {};
    const renderer = getRenderer();
    const { card, body, closeBtn } = createCardShell(targetDoc);

    const inner = renderer.renderVerdictCard(targetDoc, rawResponse, analyzedText, {
      secondaryLabel: "Close",
      onSecondaryAction: () => card.remove(),
    });
    body.appendChild(inner);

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

  /**
   * Render Buyhatke-style contextual Gmail overlay badge/card inside Shadow DOM.
   * Zero innerHTML; all text via textContent.
   */
  function showGmailOverlay(doc, state, handlers) {
    const targetDoc = doc || document;
    const h = handlers || {};
    const st = state || {};
    const renderer = getRenderer();
    const { rootContainer } = ensureShadowHost(targetDoc);

    let dock = rootContainer.querySelector(`#${GMAIL_DOCK_ID}`);
    if (!dock) {
      dock = targetDoc.createElement("aside");
      dock.id = GMAIL_DOCK_ID;
      dock.setAttribute("aria-label", "PAUSE Gmail protection");
      dock.setAttribute("aria-live", "polite");
      rootContainer.appendChild(dock);
    }
    dock.textContent = "";

    // Compact pill in inbox view (never scans inbox)
    if (!st.emailOpen) {
      dock.className = "pause-gmail-dock pause-gmail-dock-compact";
      const top = targetDoc.createElement("div");
      top.className = "pause-dock-top";

      const brand = targetDoc.createElement("div");
      brand.className = "pause-brand";
      const mark = targetDoc.createElement("span");
      mark.className = "pause-mark";
      mark.setAttribute("aria-hidden", "true");
      mark.textContent = "||";
      const lbl = targetDoc.createElement("span");
      lbl.textContent = "PAUSE";
      brand.appendChild(mark);
      brand.appendChild(lbl);

      const toggleBtn = targetDoc.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.id = "pause-gmail-toggle-btn";
      toggleBtn.className = `pause-dock-toggle ${st.autoCheck ? "pause-dock-toggle-on" : "pause-dock-toggle-off"}`;
      toggleBtn.setAttribute("aria-pressed", st.autoCheck ? "true" : "false");
      toggleBtn.textContent = st.autoCheck ? "Auto-check: ON" : "Auto-check: OFF";
      toggleBtn.addEventListener("click", () => {
        if (typeof h.onToggleAutoCheck === "function") h.onToggleAutoCheck();
      });

      top.appendChild(brand);
      top.appendChild(toggleBtn);
      dock.appendChild(top);
      return dock;
    }

    // Expanded contextual card when an email is open
    dock.className = "pause-gmail-dock";
    const top = targetDoc.createElement("div");
    top.className = "pause-dock-top";

    const brand = targetDoc.createElement("div");
    brand.className = "pause-brand";
    const mark = targetDoc.createElement("span");
    mark.className = "pause-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "||";
    const lbl = targetDoc.createElement("span");
    lbl.textContent = "PAUSE";
    brand.appendChild(mark);
    brand.appendChild(lbl);

    const toggleBtn = targetDoc.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.id = "pause-gmail-toggle-btn";
    toggleBtn.className = `pause-dock-toggle ${st.autoCheck ? "pause-dock-toggle-on" : "pause-dock-toggle-off"}`;
    toggleBtn.setAttribute("aria-pressed", st.autoCheck ? "true" : "false");
    toggleBtn.textContent = st.autoCheck ? "Auto-check: ON" : "Auto-check: OFF";
    toggleBtn.addEventListener("click", () => {
      if (typeof h.onToggleAutoCheck === "function") h.onToggleAutoCheck();
    });

    top.appendChild(brand);
    top.appendChild(toggleBtn);
    dock.appendChild(top);

    const body = targetDoc.createElement("div");
    body.className = "pause-dock-body";

    const statusBox = targetDoc.createElement("div");
    const actionsRow = targetDoc.createElement("div");
    actionsRow.className = "pause-dock-actions";

    if (st.phase === "loading") {
      statusBox.className = "pause-dock-status verdict-unsure";
      const head = targetDoc.createElement("p");
      head.className = "pause-headline";
      head.textContent = "Checking this email...";
      const sub = targetDoc.createElement("p");
      sub.className = "pause-muted";
      sub.textContent = "Reading sender, subject, text, and links.";
      statusBox.appendChild(head);
      statusBox.appendChild(sub);
    } else if (st.phase === "result" && st.analysis && renderer) {
      const adapted = renderer.adaptBackendResponse(st.analysis, st.analyzedText || "");
      statusBox.className = `pause-dock-status ${adapted.className}`;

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

      const head = targetDoc.createElement("p");
      head.className = "pause-headline";
      head.textContent = adapted.headline;

      statusBox.appendChild(row);
      statusBox.appendChild(head);

      if (adapted.tactics.length > 0 && adapted.tactics[0].quote) {
        const q = targetDoc.createElement("span");
        q.className = "pause-quote";
        q.textContent = `"${adapted.tactics[0].quote}"`;
        statusBox.appendChild(q);
      }

      const detailsBtn = targetDoc.createElement("button");
      detailsBtn.type = "button";
      detailsBtn.id = "pause-gmail-details-btn";
      detailsBtn.className = "pause-btn pause-btn-primary";
      detailsBtn.textContent = "Details";
      detailsBtn.addEventListener("click", () => {
        if (typeof h.onShowDetails === "function") h.onShowDetails();
      });
      actionsRow.appendChild(detailsBtn);

      const recheckBtn = targetDoc.createElement("button");
      recheckBtn.type = "button";
      recheckBtn.id = "pause-gmail-check-btn";
      recheckBtn.className = "pause-btn pause-btn-secondary";
      recheckBtn.textContent = "Recheck";
      recheckBtn.addEventListener("click", () => {
        if (typeof h.onManualCheck === "function") h.onManualCheck();
      });
      actionsRow.appendChild(recheckBtn);
    } else if (st.phase === "error") {
      statusBox.className = "pause-dock-status verdict-unsure";
      const row = targetDoc.createElement("div");
      row.className = "pause-verdict-row";
      const iconEl = targetDoc.createElement("span");
      iconEl.className = "pause-icon";
      iconEl.setAttribute("aria-hidden", "true");
      iconEl.textContent = "?";
      const badgeEl = targetDoc.createElement("span");
      badgeEl.textContent = st.errorCode === "permission_required" ? "NEEDS PERMISSION" : "COULD NOT CHECK";
      row.appendChild(iconEl);
      row.appendChild(badgeEl);

      const msg = targetDoc.createElement("p");
      msg.className = "pause-headline";
      msg.textContent = st.error || "Could not check this email right now.";
      statusBox.appendChild(row);
      statusBox.appendChild(msg);

      if (st.errorCode === "permission_required" && typeof h.onFixAccess === "function") {
        const fixBtn = targetDoc.createElement("button");
        fixBtn.type = "button";
        fixBtn.className = "pause-btn pause-btn-primary pause-fix-access-btn";
        fixBtn.textContent = "Fix access";
        fixBtn.addEventListener("click", h.onFixAccess);
        actionsRow.appendChild(fixBtn);
      }

      const retryBtn = targetDoc.createElement("button");
      retryBtn.type = "button";
      retryBtn.id = "pause-gmail-check-btn";
      retryBtn.className = "pause-btn pause-btn-secondary";
      retryBtn.textContent = "Retry";
      retryBtn.addEventListener("click", () => {
        if (typeof h.onManualCheck === "function") h.onManualCheck();
      });
      actionsRow.appendChild(retryBtn);
    } else {
      // Auto-check OFF or idle on open email
      statusBox.className = "pause-dock-status verdict-unsure";
      const head = targetDoc.createElement("p");
      head.className = "pause-headline";
      head.textContent = st.autoCheck ? "Ready to check this email." : "Auto-check is OFF.";
      statusBox.appendChild(head);

      const checkBtn = targetDoc.createElement("button");
      checkBtn.type = "button";
      checkBtn.id = "pause-gmail-check-btn";
      checkBtn.className = "pause-btn pause-btn-primary";
      checkBtn.textContent = "Check this email with PAUSE";
      checkBtn.addEventListener("click", () => {
        if (typeof h.onManualCheck === "function") h.onManualCheck();
      });
      actionsRow.appendChild(checkBtn);
    }

    body.appendChild(statusBox);
    if (actionsRow.childNodes.length > 0) {
      body.appendChild(actionsRow);
    }

    const disc = targetDoc.createElement("p");
    disc.className = "pause-dock-disclosure";
    disc.textContent = st.autoCheck
      ? "Auto-check sends the open email's sender, subject, text & links to your PAUSE server. Click Auto-check to turn OFF."
      : "Auto-check is OFF. Nothing is sent unless you click Check or turn Auto-check ON.";
    body.appendChild(disc);

    dock.appendChild(body);
    return dock;
  }

  return {
    HOST_ID,
    GMAIL_DOCK_ID,
    adaptBackendResponse: (...args) => getRenderer().adaptBackendResponse(...args),
    ensureShadowHost,
    showCheckingCard,
    showErrorCard,
    showResultCard,
    closeResultCard,
    showGmailOverlay,
  };
});
