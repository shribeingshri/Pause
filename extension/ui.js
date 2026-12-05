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
      .pause-trigger {
        min-height: 44px;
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

  return {
    HOST_ID,
    adaptBackendResponse: (...args) => getRenderer().adaptBackendResponse(...args),
    ensureShadowHost,
    showCheckingCard,
    showErrorCard,
    showResultCard,
    closeResultCard,
  };
});
