/**
 * PAUSE — WhatsApp Web integration (https://web.whatsapp.com/*).
 *
 * Privacy defaults:
 * - PAUSE mode starts OFF (click-to-check single bubble).
 * - Auto-check new incoming messages starts OFF (opt-in only).
 * - When both are OFF, zero message extraction or observation happens.
 * - Even when enabled, NEVER scans chat lists (#pane-side), NEVER scans full chat history,
 *   and NEVER sends contact names, phone numbers, or group names.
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
  const AUTO_PILL_ID = "pause-whatsapp-auto-pill";
  const DOCK_ID = "pause-whatsapp-dock";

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
    const syncStorage =
      env.syncStorage ||
      (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync ? chrome.storage.sync : null);

    if (!doc || !ext || !pauseUi) return null;

    let pauseModeOn = false; // MUST start OFF
    let whatsappAutoCheck = env.initialAutoCheck !== undefined ? Boolean(env.initialAutoCheck) : false; // MUST start OFF
    let isAnalyzing = false;
    const handledEvents = new WeakSet();
    const checkedBubbles = new WeakSet();
    let incomingObserver = null;

    async function loadAutoCheckSetting() {
      if (!syncStorage || typeof syncStorage.get !== "function") return;
      try {
        const res = await syncStorage.get({ whatsappAutoCheck: false });
        whatsappAutoCheck = Boolean(res.whatsappAutoCheck);
      } catch {
        whatsappAutoCheck = false;
      }
    }

    async function persistAutoCheck(val) {
      whatsappAutoCheck = Boolean(val);
      if (syncStorage && typeof syncStorage.set === "function") {
        try {
          await syncStorage.set({ whatsappAutoCheck });
        } catch {
          // Ignore storage error
        }
      }
    }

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

    function updateModePillUI(pill) {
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

    function updateAutoPillUI(autoPill) {
      if (!autoPill) return;
      autoPill.textContent = whatsappAutoCheck ? "Auto incoming: ON" : "Auto incoming: OFF";
      autoPill.className = whatsappAutoCheck ? "pause-pill pause-pill-on" : "pause-pill pause-pill-off";
      autoPill.setAttribute("aria-pressed", whatsappAutoCheck ? "true" : "false");
      autoPill.setAttribute(
        "aria-label",
        whatsappAutoCheck
          ? "Auto-check new incoming messages in this open chat is ON. Click to turn OFF."
          : "Auto-check new incoming messages in this open chat is OFF. Click to opt in."
      );
    }

    function renderDock() {
      const { rootContainer } = pauseUi.ensureShadowHost(doc);
      let dock = rootContainer.querySelector(`#${DOCK_ID}`);
      if (!dock) {
        dock = doc.createElement("div");
        dock.id = DOCK_ID;
        dock.className = "pause-wa-dock";
        rootContainer.appendChild(dock);
      }

      let pill = dock.querySelector(`#${PILL_ID}`);
      if (!pill) {
        pill = doc.createElement("button");
        pill.type = "button";
        pill.id = PILL_ID;
        pill.addEventListener("click", () => {
          pauseModeOn = !pauseModeOn;
          updateModePillUI(pill);
          if (!pauseModeOn && !whatsappAutoCheck) {
            pauseUi.closeResultCard(doc);
          }
        });
        dock.appendChild(pill);
      }

      let autoPill = dock.querySelector(`#${AUTO_PILL_ID}`);
      if (!autoPill) {
        autoPill = doc.createElement("button");
        autoPill.type = "button";
        autoPill.id = AUTO_PILL_ID;
        autoPill.addEventListener("click", async () => {
          await persistAutoCheck(!whatsappAutoCheck);
          updateAutoPillUI(autoPill);
          syncIncomingObserver();
          if (!whatsappAutoCheck && !pauseModeOn) {
            pauseUi.closeResultCard(doc);
          }
        });
        dock.appendChild(autoPill);
      }

      updateModePillUI(pill);
      updateAutoPillUI(autoPill);
      return { pill, autoPill };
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

    async function analyzeBubbleElement(bubble, targetElement, showAllVerdicts) {
      if (!bubble || checkedBubbles.has(bubble)) return;
      checkedBubbles.add(bubble);

      const anchorRect =
        typeof bubble.getBoundingClientRect === "function" ? bubble.getBoundingClientRect() : null;
      const extracted = ext.extractWhatsAppBubble(targetElement || bubble);
      const textToAnalyze = extracted ? extracted.text : "";
      if (!textToAnalyze) return;

      isAnalyzing = true;
      if (showAllVerdicts) {
        pauseUi.showCheckingCard(doc, anchorRect);
      }

      try {
        // Send ONLY { text, channel: "whatsapp" } — never sender/contact/phone/chat name
        const resp = await sendAnalyzeRequest({
          type: "ANALYZE",
          text: textToAnalyze,
          channel: "whatsapp",
        });

        if (!resp || !resp.ok) {
          if (showAllVerdicts || (resp && resp.errorCode === "permission_required")) {
            pauseUi.showErrorCard(
              doc,
              {
                error:
                  (resp && resp.error) ||
                  "PAUSE background service did not reply. Refresh WhatsApp Web or check Options.",
                errorCode: resp && resp.errorCode,
              },
              { anchorRect, onFixAccess: openOptions }
            );
          }
          return;
        }

        const verdict = resp.analysis && resp.analysis.verdict;
        if (showAllVerdicts || verdict === "likely_scam" || verdict === "be_careful") {
          pauseUi.showResultCard(doc, resp.analysis, textToAnalyze, {
            anchorRect,
            onFixAccess: openOptions,
          });
        }
      } finally {
        isAnalyzing = false;
      }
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

      const anchorRect =
        typeof bubble.getBoundingClientRect === "function" ? bubble.getBoundingClientRect() : null;

      // Selection takes priority if user selected text
      const selected = ext.getSelectedText(win);
      if (selected) {
        isAnalyzing = true;
        pauseUi.showCheckingCard(doc, anchorRect);
        try {
          const resp = await sendAnalyzeRequest({
            type: "ANALYZE",
            text: selected,
            channel: "whatsapp",
          });
          if (!resp || !resp.ok) {
            pauseUi.showErrorCard(
              doc,
              {
                error:
                  (resp && resp.error) ||
                  "PAUSE background service did not reply. Refresh WhatsApp Web or check Options.",
                errorCode: resp && resp.errorCode,
              },
              { anchorRect, onFixAccess: openOptions }
            );
          } else {
            pauseUi.showResultCard(doc, resp.analysis, selected, {
              anchorRect,
              onFixAccess: openOptions,
            });
          }
        } finally {
          isAnalyzing = false;
        }
        return;
      }

      const extracted = ext.extractWhatsAppBubble(target);
      if (!extracted || !extracted.text) {
        pauseUi.showErrorCard(
          doc,
          "I couldn't read this message. Select the text and right-click, then choose Check with PAUSE.",
          { anchorRect, onFixAccess: openOptions }
        );
        return;
      }

      // Allow manual re-checking of an already clicked bubble by bypassing checkedBubbles
      checkedBubbles.delete(bubble);
      await analyzeBubbleElement(bubble, target, true);
    }

    function processAddedIncomingNodes(addedNodes) {
      if (!whatsappAutoCheck) return;
      for (let i = 0; i < addedNodes.length; i += 1) {
        const node = addedNodes[i];
        if (!node || node.nodeType !== 1) continue;
        if (node.closest && node.closest(`#pane-side, [data-testid="chat-list"], #${pauseUi.HOST_ID}`)) {
          continue;
        }

        const candidates = [];
        if (node.matches && node.matches(".message-in")) {
          candidates.push(node);
        } else if (node.querySelectorAll) {
          const nested = node.querySelectorAll(".message-in");
          for (let j = 0; j < nested.length; j += 1) {
            candidates.push(nested[j]);
          }
        }

        for (let k = 0; k < candidates.length; k += 1) {
          const cand = candidates[k];
          if (cand.closest && cand.closest('#pane-side, [data-testid="chat-list"]')) continue;
          const bubble = ext.findWhatsAppBubbleAncestor(cand);
          if (bubble && !checkedBubbles.has(bubble)) {
            analyzeBubbleElement(bubble, cand, false);
          }
        }
      }
    }

    function syncIncomingObserver() {
      if (incomingObserver) {
        incomingObserver.disconnect();
        incomingObserver = null;
      }
      if (!whatsappAutoCheck) return;

      const ObserverCtor =
        env.MutationObserver ||
        (win && win.MutationObserver) ||
        (typeof MutationObserver !== "undefined" ? MutationObserver : null);
      if (!ObserverCtor || !doc.body) return;

      // Observe only the active chat panel if present (fallback to doc.body, still rejecting #pane-side)
      const targetRoot =
        doc.querySelector('[data-testid="conversation-panel-messages"], #main') || doc.body;
      incomingObserver = new ObserverCtor((mutations) => {
        if (!whatsappAutoCheck) return;
        for (let i = 0; i < mutations.length; i += 1) {
          const mut = mutations[i];
          if (mut.addedNodes && mut.addedNodes.length > 0) {
            processAddedIncomingNodes(mut.addedNodes);
          }
        }
      });
      incomingObserver.observe(targetRoot, { childList: true, subtree: true });
    }

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "sync" && changes.whatsappAutoCheck) {
          whatsappAutoCheck = Boolean(changes.whatsappAutoCheck.newValue);
          updateAutoPillUI(doc.getElementById(pauseUi.HOST_ID)?.shadowRoot?.getElementById(AUTO_PILL_ID));
          syncIncomingObserver();
        }
      });
    }

    doc.addEventListener("click", handleCaptureClick, { capture: true });
    const { pill, autoPill } = renderDock();
    const readyPromise = loadAutoCheckSetting().then(() => {
      updateAutoPillUI(autoPill);
      syncIncomingObserver();
    });

    const cleanup = () => {
      doc.removeEventListener("click", handleCaptureClick, { capture: true });
      if (incomingObserver) {
        incomingObserver.disconnect();
        incomingObserver = null;
      }
      if (win && win.removeEventListener) {
        win.removeEventListener("unload", cleanup);
      }
    };

    if (win && win.addEventListener) {
      win.addEventListener("unload", cleanup);
    }

    return {
      readyPromise,
      pill,
      autoPill,
      isModeOn: () => pauseModeOn,
      isAutoCheckOn: () => whatsappAutoCheck,
      setModeForTest: (val) => {
        pauseModeOn = Boolean(val);
        updateModePillUI(pill);
      },
      setAutoCheckForTest: (val) => {
        whatsappAutoCheck = Boolean(val);
        updateAutoPillUI(autoPill);
        syncIncomingObserver();
      },
      processAddedIncomingNodes,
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

  return { initWhatsAppController, PILL_ID, AUTO_PILL_ID, DOCK_ID };
});
