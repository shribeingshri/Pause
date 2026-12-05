/**
 * PAUSE — Gmail Web integration (https://mail.google.com/*).
 *
 * Privacy defaults:
 * - Never scans the Gmail inbox or message list.
 * - Injects "Check this email with PAUSE" ONLY when an individual email is open.
 * - Selected text always takes priority over automatic email extraction.
 * - Optional "Auto-check emails I open" is OFF by default in chrome.storage.sync.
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

    let gmailAutoCheck = false;
    const checkedKeys = new Set(); // Stores only hashed messageKey, never raw email text
    let debounceTimer = null;
    let isAnalyzing = false;

    async function loadAutoCheckSetting() {
      if (!syncStorage || typeof syncStorage.get !== "function") return;
      try {
        const res = await syncStorage.get({ gmailAutoCheck: false });
        gmailAutoCheck = Boolean(res.gmailAutoCheck);
      } catch {
        gmailAutoCheck = false;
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

    function getAnchorRectForGmail(docRef) {
      const subjectEl = docRef.querySelector(
        '[role="main"] h2.hP, [role="main"] h2[data-legacy-thread-id], [role="main"] [data-thread-perm-id] h2'
      );
      if (subjectEl && typeof subjectEl.getBoundingClientRect === "function") {
        const rect = subjectEl.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.height > 0) {
          return rect;
        }
      }
      return null;
    }

    async function runCheck(triggerSource) {
      if (isAnalyzing) return;
      const selected = ext.getSelectedText(win);
      let textToAnalyze = "";
      let sender = null;

      if (selected && triggerSource !== "auto") {
        // Selection always takes priority over automatic extraction
        textToAnalyze = selected;
      } else {
        const extracted = ext.extractGmail(doc);
        if (!extracted || !extracted.text) {
          if (triggerSource === "manual") {
            pauseUi.showErrorCard(
              doc,
              "I couldn't read this message. Select the text and right-click, then choose Check with PAUSE.",
              { onOpenSettings: openOptions }
            );
          }
          return;
        }
        textToAnalyze = extracted.text;
        sender = extracted.sender || null;
        if (extracted.messageKey) {
          checkedKeys.add(extracted.messageKey);
        }
      }

      isAnalyzing = true;
      pauseUi.showCheckingCard(doc);

      const message = {
        type: "ANALYZE",
        text: textToAnalyze,
        channel: "gmail",
      };
      if (sender) {
        message.sender = sender;
      }

      try {
        const resp = await sendAnalyzeRequest(message);
        if (!resp || !resp.ok) {
          pauseUi.showErrorCard(
            doc,
            {
              error: (resp && resp.error) || "PAUSE background service did not reply. Refresh Gmail or check Options.",
              errorCode: resp && resp.errorCode,
            },
            { onFixAccess: openOptions }
          );
          return;
        }
        pauseUi.showResultCard(doc, resp.analysis, textToAnalyze, {
          onFixAccess: openOptions,
        });
      } finally {
        isAnalyzing = false;
      }
    }

    function positionButton(btn) {
      const rect = getAnchorRectForGmail(doc);
      if (rect && win && rect.top >= 0 && rect.top < (win.innerHeight || 800) - 60) {
        btn.className = "pause-trigger";
        btn.style.position = "fixed";
        const top = Math.max(8, Math.round(rect.top));
        const left = Math.min(
          Math.max(12, Math.round(rect.right + 12)),
          Math.max(12, (win.innerWidth || 1024) - 245)
        );
        btn.style.top = `${top}px`;
        btn.style.left = `${left}px`;
        btn.style.right = "auto";
        btn.style.bottom = "auto";
      } else {
        btn.className = "pause-trigger pause-trigger-floating";
        btn.style.position = "fixed";
        btn.style.top = "auto";
        btn.style.left = "auto";
        btn.style.right = "18px";
        btn.style.bottom = "18px";
      }
    }

    function syncInjectedButton() {
      const extracted = ext.extractGmail(doc);
      const { rootContainer } = pauseUi.ensureShadowHost(doc);
      let btn = rootContainer.querySelector(`#${BUTTON_ID}`);

      if (!extracted) {
        if (btn) btn.remove();
        return;
      }

      if (!btn) {
        btn = doc.createElement("button");
        btn.type = "button";
        btn.id = BUTTON_ID;
        btn.setAttribute("aria-label", "Check this email with PAUSE");
        btn.textContent = "Check this email with PAUSE";
        btn.addEventListener("click", () => runCheck("manual"));
        rootContainer.appendChild(btn);
      }
      positionButton(btn);

      if (gmailAutoCheck && extracted.messageKey && !checkedKeys.has(extracted.messageKey)) {
        checkedKeys.add(extracted.messageKey);
        runCheck("auto");
      }
    }

    function scheduleSync() {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        syncInjectedButton();
      }, 250);
    }

    let observer = null;
    const ObserverCtor = env.MutationObserver || (win && win.MutationObserver) || (typeof MutationObserver !== "undefined" ? MutationObserver : null);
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
        }
      });
    }

    const onHashOrUnload = () => scheduleSync();
    const cleanup = () => {
      if (observer) observer.disconnect();
      if (debounceTimer) clearTimeout(debounceTimer);
      if (win && win.removeEventListener) {
        win.removeEventListener("hashchange", onHashOrUnload);
        win.removeEventListener("resize", onHashOrUnload);
        win.removeEventListener("unload", cleanup);
      }
    };

    if (win && win.addEventListener) {
      win.addEventListener("hashchange", onHashOrUnload);
      win.addEventListener("resize", onHashOrUnload);
      win.addEventListener("unload", cleanup);
    }

    loadAutoCheckSetting().then(syncInjectedButton);

    return {
      syncInjectedButton,
      runCheck,
      cleanup,
      getCheckedKeysCount: () => checkedKeys.size,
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
