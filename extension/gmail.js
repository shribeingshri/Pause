/**
 * PAUSE — Buyhatke-style Gmail Web integration (https://mail.google.com/*).
 *
 * Behaviour:
 * - Initialises automatically when Gmail loads and watches SPA navigation via MutationObserver.
 * - Never scans the inbox list when on the inbox view or when protection is OFF.
 * - When an individual email opens (and Auto-check is ON, default ON), extracts sender name,
 *   sender email, subject, visible body, and link destinations, deduplicates by messageKey,
 *   sends to background.js -> /api/analyze, and shows an unobtrusive Shadow DOM verdict card.
 * - Switching to another email immediately cancels stale display and analyses the new email.
 * - Includes an explicit ON/OFF toggle and clear disclosure right inside Gmail.
 */
(function (root, factory) {
  const api = factory(
    root.PauseExtractors || (typeof require === "function" ? require("./extractors.js") : null),
    root.PauseUI || (typeof require === "function" ? require("./ui.js") : null)
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseGmail = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (extractors, ui) {
  "use strict";

  const BUTTON_ID = "pause-gmail-check-btn";

  function initGmailController(customEnv) {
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

    // Default ON for Buyhatke-style Gmail experience; user can toggle OFF anytime
    let gmailAutoCheck = env.initialAutoCheck !== undefined ? Boolean(env.initialAutoCheck) : true;
    const verdictCache = new Map(); // messageKey -> { status, analysis?, errorCode?, error?, analyzedText? }
    let debounceTimer = null;
    let activeMessageKey = null;
    let requestCounter = 0;

    async function loadAutoCheckSetting() {
      if (!syncStorage || typeof syncStorage.get !== "function") return;
      try {
        const res = await syncStorage.get({ gmailAutoCheck: true });
        gmailAutoCheck = Boolean(res.gmailAutoCheck);
      } catch {
        gmailAutoCheck = true;
      }
    }

    async function persistAutoCheck(val) {
      gmailAutoCheck = Boolean(val);
      if (syncStorage && typeof syncStorage.set === "function") {
        try {
          await syncStorage.set({ gmailAutoCheck });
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
            error: "PAUSE extension updated or reloaded. Refresh Gmail and try again.",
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

    function renderDock(state) {
      pauseUi.showGmailOverlay(doc, state, {
        onToggleAutoCheck: async () => {
          await persistAutoCheck(!gmailAutoCheck);
          if (!gmailAutoCheck) {
            pauseUi.closeResultCard(doc);
          }
          await syncGmailState();
        },
        onManualCheck: () => runCheck("manual"),
        onShowDetails: () => {
          const cached = activeMessageKey ? verdictCache.get(activeMessageKey) : null;
          if (cached && cached.status === "result") {
            pauseUi.showResultCard(doc, cached.analysis, cached.analyzedText, {
              onFixAccess: openOptions,
            });
          } else {
            runCheck("manual");
          }
        },
        onFixAccess: openOptions,
      });
    }

    async function runCheck(triggerSource, preExtracted) {
      const selected = triggerSource === "manual" ? ext.getSelectedText(win) : "";
      let extracted = preExtracted || null;
      let textToAnalyze = "";
      let sender = null;
      let msgKey = activeMessageKey;

      if (selected && triggerSource === "manual") {
        textToAnalyze = selected;
      } else {
        if (!extracted) extracted = ext.extractGmail(doc);
        if (!extracted || !extracted.text) {
          if (triggerSource === "manual") {
            pauseUi.showErrorCard(
              doc,
              "I couldn't read this message. Select the text and right-click, then choose Check with PAUSE.",
              { onFixAccess: openOptions }
            );
          }
          return;
        }
        textToAnalyze = extracted.text;
        sender = extracted.sender || null;
        msgKey = extracted.messageKey;
      }

      if (msgKey) {
        activeMessageKey = msgKey;
        verdictCache.set(msgKey, { status: "loading" });
      }

      const reqSeq = ++requestCounter;
      renderDock({
        emailOpen: true,
        autoCheck: gmailAutoCheck,
        phase: "loading",
      });

      const message = {
        type: "ANALYZE",
        text: textToAnalyze,
        channel: "gmail",
      };
      if (sender) {
        message.sender = sender;
      }

      const resp = await sendAnalyzeRequest(message);

      // Discard stale response if user already navigated to another email
      if (reqSeq !== requestCounter || (msgKey && activeMessageKey !== msgKey)) {
        return;
      }

      if (!resp || !resp.ok) {
        const errObj = {
          status: "error",
          errorCode: (resp && resp.errorCode) || "server_unreachable",
          error: (resp && resp.error) || "PAUSE background service did not reply. Refresh Gmail or check Options.",
        };
        if (msgKey) verdictCache.set(msgKey, errObj);
        renderDock(
          Object.assign(
            {
              emailOpen: true,
              autoCheck: gmailAutoCheck,
              phase: "error",
            },
            errObj
          )
        );
        return;
      }

      const okObj = {
        status: "result",
        analysis: resp.analysis,
        analyzedText: textToAnalyze,
      };
      if (msgKey) verdictCache.set(msgKey, okObj);
      renderDock({
        emailOpen: true,
        autoCheck: gmailAutoCheck,
        phase: "result",
        analysis: resp.analysis,
        analyzedText: textToAnalyze,
      });
    }

    async function syncGmailState() {
      const extracted = ext.extractGmail(doc);
      if (!extracted) {
        activeMessageKey = null;
        pauseUi.closeResultCard(doc);
        renderDock({ emailOpen: false, autoCheck: gmailAutoCheck });
        return;
      }

      const isNewEmail = extracted.messageKey !== activeMessageKey;
      activeMessageKey = extracted.messageKey;
      if (isNewEmail) {
        pauseUi.closeResultCard(doc);
      }

      const cached = verdictCache.get(extracted.messageKey);
      if (cached) {
        if (cached.status === "loading") {
          renderDock({ emailOpen: true, autoCheck: gmailAutoCheck, phase: "loading" });
        } else if (cached.status === "result") {
          renderDock({
            emailOpen: true,
            autoCheck: gmailAutoCheck,
            phase: "result",
            analysis: cached.analysis,
            analyzedText: cached.analyzedText,
          });
        } else if (cached.status === "error") {
          renderDock({
            emailOpen: true,
            autoCheck: gmailAutoCheck,
            phase: "error",
            errorCode: cached.errorCode,
            error: cached.error,
          });
        }
        return;
      }

      if (gmailAutoCheck) {
        await runCheck("auto", extracted);
      } else {
        renderDock({ emailOpen: true, autoCheck: false, phase: "idle" });
      }
    }

    function scheduleSync() {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        syncGmailState();
      }, 250);
    }

    let observer = null;
    const ObserverCtor =
      env.MutationObserver ||
      (win && win.MutationObserver) ||
      (typeof MutationObserver !== "undefined" ? MutationObserver : null);
    if (ObserverCtor && doc.body) {
      observer = new ObserverCtor((mutations) => {
        for (let i = 0; i < mutations.length; i += 1) {
          const t = mutations[i].target;
          if (t && t.id === pauseUi.HOST_ID) return;
        }
        scheduleSync();
      });
      observer.observe(doc.body, { childList: true, subtree: true });
    }

    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "sync" && changes.gmailAutoCheck) {
          gmailAutoCheck = Boolean(changes.gmailAutoCheck.newValue);
          syncGmailState();
        }
      });
    }

    const onNav = () => scheduleSync();
    const cleanup = () => {
      if (observer) observer.disconnect();
      if (debounceTimer) clearTimeout(debounceTimer);
      if (win && win.removeEventListener) {
        win.removeEventListener("hashchange", onNav);
        win.removeEventListener("unload", cleanup);
      }
    };

    if (win && win.addEventListener) {
      win.addEventListener("hashchange", onNav);
      win.addEventListener("unload", cleanup);
    }

    const readyPromise = loadAutoCheckSetting().then(syncGmailState);

    return {
      readyPromise,
      syncInjectedButton: syncGmailState,
      syncGmailState,
      runCheck,
      cleanup,
      getCheckedKeysCount: () => verdictCache.size,
      isAutoCheckOn: () => gmailAutoCheck,
      setAutoCheckForTest: (val) => {
        gmailAutoCheck = Boolean(val);
      },
    };
  }

  if (
    typeof window !== "undefined" &&
    window.location &&
    String(window.location.hostname || "").includes("mail.google.com")
  ) {
    initGmailController();
  }

  return { initGmailController, BUTTON_ID };
});
