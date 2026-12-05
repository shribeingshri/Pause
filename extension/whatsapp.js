/**
 * PAUSE — WhatsApp Web integration (https://web.whatsapp.com/*).
 *
 * Privacy defaults:
 * - PAUSE mode starts OFF.
 * - When OFF, no message extraction or click-triggered reading happens.
 * - When ON, only the single message bubble you click is read (never chat lists,
 *   never contact names, never phone numbers, never chat history).
 */
(function (root, factory) {
  const api = factory(
    root.PauseExtractors || (typeof require === "function" ? require("./extractors.js") : null),
    root.PauseUI || (typeof require === "function" ? require("./ui.js") : null)
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseWhatsApp = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (extractors, ui) {
  "use strict";

  const PILL_ID = "pause-whatsapp-mode-pill";

  function initWhatsAppController(customEnv) {
    const env = customEnv || {};
    const doc = env.document || (typeof document !== "undefined" ? document : null);
    const win = env.window || (typeof window !== "undefined" ? window : null);
    const ext = env.extractors || extractors;
    const pauseUi = env.ui || ui;
    const sendMessage =
      env.sendMessage ||
      (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage
        ? (msg) => chrome.runtime.sendMessage(msg)
        : null);

    if (!doc || !ext || !pauseUi) return null;

    let pauseModeOn = false; // MUST start OFF
    let isAnalyzing = false;
    const handledEvents = new WeakSet();

    function sendAnalyzeRequest(payload) {
      if (!sendMessage) {
        return Promise.resolve({
          ok: false,
          errorCode: "server_unreachable",
          error: "Extension messaging is unavailable. Reload this tab and try again.",
        });
      }
      return new Promise((resolve) => {
        try {
          const maybePromise = sendMessage(payload, (resp) => resolve(resp));
          if (maybePromise && typeof maybePromise.then === "function") {
            maybePromise.then(resolve).catch(() =>
              resolve({
                ok: false,
                errorCode: "server_unreachable",
                error: "PAUSE background service did not reply. Reload the extension and try again.",
              })
            );
          }
        } catch {
          resolve({
            ok: false,
            errorCode: "server_unreachable",
            error: "PAUSE extension updated or reloaded. Refresh WhatsApp Web and try again.",
          });
        }
      });
    }

    function openOptions() {
      if (sendMessage) {
        try {
          sendMessage({ type: "OPEN_OPTIONS" });
        } catch {
          // Ignore
        }
      }
    }

    function updatePillUI(pill) {
      if (!pill) return;
      pill.textContent = pauseModeOn ? "PAUSE mode: ON" : "PAUSE mode: OFF";
      pill.className = pauseModeOn ? "pause-pill pause-pill-on" : "pause-pill pause-pill-off";
      pill.setAttribute("aria-pressed", pauseModeOn ? "true" : "false");
      pill.setAttribute(
        "aria-label",
        pauseModeOn
          ? "PAUSE mode is ON. Click any WhatsApp message to check it, or click here to turn OFF."
          : "PAUSE mode is OFF. Click to turn ON message checking."
      );
    }

    function renderModePill() {
      const { rootContainer } = pauseUi.ensureShadowHost(doc);
      let pill = rootContainer.querySelector(`#${PILL_ID}`);
      if (!pill) {
        pill = doc.createElement("button");
        pill.type = "button";
        pill.id = PILL_ID;
        pill.addEventListener("click", () => {
          pauseModeOn = !pauseModeOn;
          updatePillUI(pill);
          if (!pauseModeOn) {
            pauseUi.closeResultCard(doc);
          }
        });
        rootContainer.appendChild(pill);
      }
      updatePillUI(pill);
      return pill;
    }

    function isClickInsidePauseUI(event) {
      if (typeof event.composedPath === "function") {
        const path = event.composedPath();
        for (let i = 0; i < path.length; i += 1) {
          if (path[i] && path[i].id === pauseUi.HOST_ID) return true;
        }
      }
      const target = event.target;
      return Boolean(target && target.closest && target.closest(`#${pauseUi.HOST_ID}`));
    }

    async function handleCaptureClick(event) {
      // Strictly NO extraction or reading when PAUSE mode is OFF
      if (!pauseModeOn) return;
      if (!event || handledEvents.has(event)) return;
      if (isClickInsidePauseUI(event)) return;

      const target = event.target;
      if (!target || target.nodeType !== 1) return;

      const bubble = ext.findWhatsAppBubbleAncestor(target);
      if (!bubble) {
        // Clicked outside a message bubble: do nothing
        return;
      }

      handledEvents.add(event);
      if (isAnalyzing) return;

      const anchorRect = typeof bubble.getBoundingClientRect === "function" ? bubble.getBoundingClientRect() : null;

      // Selection takes priority if user selected text
      const selected = ext.getSelectedText(win);
      let textToAnalyze = selected;
      if (!textToAnalyze) {
        const extracted = ext.extractWhatsAppBubble(target);
        textToAnalyze = extracted ? extracted.text : "";
      }

      if (!textToAnalyze) {
        pauseUi.showErrorCard(
          doc,
          "I couldn't read this message. Select the text and right-click, then choose Check with PAUSE.",
          { anchorRect, onOpenSettings: openOptions }
        );
        return;
      }

      isAnalyzing = true;
      pauseUi.showCheckingCard(doc, anchorRect);

      try {
        // Send ONLY { text, channel: "whatsapp" } — never sender/contact/phone/chat name
        const resp = await sendAnalyzeRequest({
          type: "ANALYZE",
          text: textToAnalyze,
          channel: "whatsapp",
        });

        if (!resp || !resp.ok) {
          pauseUi.showErrorCard(
            doc,
            {
              error: (resp && resp.error) || "PAUSE background service did not reply. Refresh WhatsApp Web or check Options.",
              errorCode: resp && resp.errorCode,
            },
            { anchorRect, onFixAccess: openOptions }
          );
          return;
        }

        pauseUi.showResultCard(doc, resp.analysis, textToAnalyze, {
          anchorRect,
          onFixAccess: openOptions,
        });
      } finally {
        isAnalyzing = false;
      }
    }

    doc.addEventListener("click", handleCaptureClick, { capture: true });
    const pill = renderModePill();

    const cleanup = () => {
      doc.removeEventListener("click", handleCaptureClick, { capture: true });
      if (win && win.removeEventListener) {
        win.removeEventListener("unload", cleanup);
      }
    };

    if (win && win.addEventListener) {
      win.addEventListener("unload", cleanup);
    }

    return {
      pill,
      isModeOn: () => pauseModeOn,
      setModeForTest: (val) => {
        pauseModeOn = Boolean(val);
        updatePillUI(pill);
      },
      handleCaptureClick,
      cleanup,
    };
  }

  if (
    typeof window !== "undefined" &&
    window.location &&
    String(window.location.hostname || "").includes("web.whatsapp.com")
  ) {
    initWhatsAppController();
  }

  return { initWhatsAppController, PILL_ID };
});
