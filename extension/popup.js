/**
 * PAUSE — Extension Popup Controller.
 *
 * - Checks host permission and /healthz live on open.
 * - Shows a real 44px "Allow access" <button> ONLY when permission is missing.
 * - Requests chrome.permissions.request({ origins: [originPattern] }) directly
 *   inside the click handler, falls back to openOptionsPage() if denied/throws,
 *   and auto-retries any pending check when access is granted.
 * - Prefills selected text and channel from the active tab, and renders verdicts
 *   inline below "Check with PAUSE" via PauseRender (never opens result.html).
 */
(function (root, factory) {
  const api = factory(
    root.PauseShared || root.PauseBackground || (typeof require === "function" ? require("./shared.js") : null),
    root.PauseRender || (typeof require === "function" ? require("./render.js") : null)
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PausePopup = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (sharedModule, renderModule) {
  "use strict";

  function getBg() {
    return sharedModule || globalThis.PauseShared || globalThis.PauseBackground;
  }

  function getRender() {
    return renderModule || globalThis.PauseRender;
  }

  function selectChannelForUrl(tabUrl) {
    if (!tabUrl) return "other";
    const lower = String(tabUrl).toLowerCase();
    if (lower.includes("mail.google.com")) return "gmail";
    if (lower.includes("web.whatsapp.com")) return "whatsapp";
    return "other";
  }

  function injectSharedCardStyles(doc) {
    const renderer = getRender();
    if (!renderer || !doc || !doc.head) return;
    if (doc.getElementById("pause-shared-card-styles")) return;
    const style = doc.createElement("style");
    style.id = "pause-shared-card-styles";
    style.textContent = renderer.getCardStyles();
    doc.head.appendChild(style);
  }

  function readPageSelectionInTab() {
    try {
      const sel = typeof window.getSelection === "function" ? window.getSelection() : null;
      return sel ? String(sel.toString() || "").trim() : "";
    } catch {
      return "";
    }
  }

  function initPopupController(customEnv) {
    const env = customEnv || {};
    const doc = env.document || (typeof document !== "undefined" ? document : null);
    const chromeApi = env.chrome || (typeof chrome !== "undefined" ? chrome : null);
    const bg = env.bg || getBg();
    const renderer = env.renderer || getRender();

    if (!doc || !bg || !renderer) return null;

    injectSharedCardStyles(doc);

    const statusEl = doc.getElementById("conn-status");
    const permBanner = doc.getElementById("permission-banner");
    const permText = doc.getElementById("permission-text");
    const allowBtn = doc.getElementById("allow-access-btn");
    const textInput = doc.getElementById("popup-text");
    const channelSelect = doc.getElementById("popup-channel");
    const analyzeBtn = doc.getElementById("analyze-btn");
    const resultArea = doc.getElementById("popup-result-area");
    const webLink = doc.getElementById("open-webapp-link");
    const optionsLink = doc.getElementById("open-options-link");

    let currentUrlCheck = bg.buildOriginPattern(bg.DEFAULT_API_URL);
    let pendingCheck = null;

    function setStatusBadge(kind, label) {
      if (!statusEl) return;
      statusEl.textContent = label;
      statusEl.classList.remove("status-ok", "status-warn", "status-fail");
      if (kind === "ok") statusEl.classList.add("status-ok");
      else if (kind === "warn") statusEl.classList.add("status-warn");
      else statusEl.classList.add("status-fail");
    }

    function showAllowAccess(show, messageText) {
      if (!permBanner || !allowBtn) return;
      if (show) {
        if (permText && messageText) permText.textContent = messageText;
        permBanner.classList.remove("hidden");
        allowBtn.classList.remove("hidden");
      } else {
        permBanner.classList.add("hidden");
        allowBtn.classList.add("hidden");
      }
    }

    function clearResultAndInput() {
      if (resultArea) {
        resultArea.textContent = "";
        resultArea.classList.add("hidden");
      }
      if (textInput) {
        textInput.value = "";
        textInput.focus();
      }
      pendingCheck = null;
    }

    function renderInlineResult(analysis, analyzedText) {
      if (!resultArea) return;
      resultArea.textContent = "";
      const card = renderer.renderVerdictCard(doc, analysis, analyzedText, {
        secondaryLabel: "Check another",
        onSecondaryAction: clearResultAndInput,
      });
      resultArea.appendChild(card);
      resultArea.classList.remove("hidden");
    }

    function renderInlineError(errorInfo) {
      if (!resultArea) return;
      resultArea.textContent = "";
      const card = renderer.renderErrorCard(doc, errorInfo, {
        secondaryLabel: "Check another",
        onSecondaryAction: clearResultAndInput,
      });
      resultArea.appendChild(card);
      resultArea.classList.remove("hidden");
    }

    function sendRuntimeMessage(msg) {
      return new Promise((resolve) => {
        if (!chromeApi || !chromeApi.runtime || typeof chromeApi.runtime.sendMessage !== "function") {
          resolve({ ok: false, errorCode: "server_unreachable", error: bg.formatErrorCause("server_unreachable", currentUrlCheck.url) });
          return;
        }
        try {
          const maybePromise = chromeApi.runtime.sendMessage(msg, (resp) => {
            if (chromeApi.runtime.lastError) {
              resolve({ ok: false, errorCode: "server_unreachable", error: bg.formatErrorCause("server_unreachable", currentUrlCheck.url) });
              return;
            }
            resolve(resp);
          });
          if (maybePromise && typeof maybePromise.then === "function") {
            maybePromise.then(resolve).catch(() =>
              resolve({ ok: false, errorCode: "server_unreachable", error: bg.formatErrorCause("server_unreachable", currentUrlCheck.url) })
            );
          }
        } catch {
          resolve({ ok: false, errorCode: "server_unreachable", error: bg.formatErrorCause("server_unreachable", currentUrlCheck.url) });
        }
      });
    }

    async function checkPermissionForCurrentUrl() {
      if (!currentUrlCheck.valid) return false;
      if (!chromeApi || !chromeApi.permissions || typeof chromeApi.permissions.contains !== "function") {
        return false;
      }
      try {
        return await chromeApi.permissions.contains({ origins: [currentUrlCheck.originPattern] });
      } catch {
        return false;
      }
    }

    async function refreshStatus() {
      const syncStore = chromeApi && chromeApi.storage && chromeApi.storage.sync;
      let rawUrl = bg.DEFAULT_API_URL;
      if (syncStore && typeof syncStore.get === "function") {
        const stored = await syncStore.get({ backendUrl: bg.DEFAULT_API_URL });
        rawUrl = stored.backendUrl || bg.DEFAULT_API_URL;
      }
      currentUrlCheck = bg.buildOriginPattern(rawUrl);

      if (!currentUrlCheck.valid) {
        setStatusBadge("fail", "Invalid server address");
        showAllowAccess(false);
        return;
      }
      if (webLink) webLink.href = currentUrlCheck.url;

      const permitted = await checkPermissionForCurrentUrl();
      if (!permitted) {
        setStatusBadge("warn", "Needs permission");
        showAllowAccess(true, `PAUSE needs permission to connect to ${currentUrlCheck.url}.`);
        return;
      }

      showAllowAccess(false);
      const health = await sendRuntimeMessage({ type: "TEST_CONNECTION", backendUrl: currentUrlCheck.url });
      if (health && health.status === "connected") {
        setStatusBadge("ok", "Connected");
      } else if (health && health.status === "permission_required") {
        setStatusBadge("warn", "Needs permission");
        showAllowAccess(true, `PAUSE needs permission to connect to ${currentUrlCheck.url}.`);
      } else {
        setStatusBadge("fail", "Server not reachable");
      }
    }

    async function runAnalyze(textOverride, channelOverride) {
      const text = (textOverride !== undefined ? textOverride : textInput.value).trim();
      const channel = channelOverride !== undefined ? channelOverride : channelSelect.value;

      if (!text) {
        renderInlineError({ errorCode: "empty_text", error: "Please paste a message first." });
        return;
      }

      if (!currentUrlCheck.valid) {
        setStatusBadge("fail", "Invalid server address");
        renderInlineError({ errorCode: "invalid_url", error: bg.formatErrorCause("invalid_url") });
        return;
      }

      // Check permission before every analyze call
      const permitted = await checkPermissionForCurrentUrl();
      if (!permitted) {
        pendingCheck = { text, channel };
        setStatusBadge("warn", "Needs permission");
        showAllowAccess(true, `PAUSE needs access to ${currentUrlCheck.url}. Click Allow access to continue.`);
        renderInlineError({
          errorCode: "permission_required",
          error: bg.formatErrorCause("permission_required", currentUrlCheck.url),
        });
        return;
      }

      showAllowAccess(false);
      analyzeBtn.disabled = true;
      analyzeBtn.textContent = "Checking...";
      if (resultArea) {
        resultArea.textContent = "Checking...";
        resultArea.classList.remove("hidden");
      }

      try {
        const resp = await sendRuntimeMessage({ type: "ANALYZE", text, channel });
        if (!resp || !resp.ok) {
          if (resp && resp.errorCode === "permission_required") {
            pendingCheck = { text, channel };
            setStatusBadge("warn", "Needs permission");
            showAllowAccess(true, `PAUSE needs access to ${currentUrlCheck.url}. Click Allow access to continue.`);
          } else if (resp && (resp.errorCode === "server_unreachable" || resp.errorCode === "timeout")) {
            setStatusBadge("fail", "Server not reachable");
          }
          renderInlineError({
            errorCode: (resp && resp.errorCode) || "server_unreachable",
            error: (resp && resp.error) || bg.formatErrorCause("server_unreachable", currentUrlCheck.url),
          });
          return;
        }

        pendingCheck = null;
        setStatusBadge("ok", "Connected");
        renderInlineResult(resp.analysis, text);
      } finally {
        analyzeBtn.disabled = false;
        analyzeBtn.textContent = "Check with PAUSE";
      }
    }

    async function handleAllowAccessClick() {
      if (!currentUrlCheck.valid) {
        if (chromeApi && chromeApi.runtime && chromeApi.runtime.openOptionsPage) {
          chromeApi.runtime.openOptionsPage();
        }
        return;
      }

      if (!chromeApi || !chromeApi.permissions || typeof chromeApi.permissions.request !== "function") {
        if (chromeApi && chromeApi.runtime && chromeApi.runtime.openOptionsPage) {
          chromeApi.runtime.openOptionsPage();
        }
        return;
      }

      let granted = false;
      try {
        granted = await chromeApi.permissions.request({ origins: [currentUrlCheck.originPattern] });
      } catch {
        granted = false;
      }

      if (!granted) {
        if (chromeApi.runtime && typeof chromeApi.runtime.openOptionsPage === "function") {
          chromeApi.runtime.openOptionsPage();
        }
        return;
      }

      showAllowAccess(false);
      await refreshStatus();

      if (pendingCheck) {
        const toRetry = pendingCheck;
        pendingCheck = null;
        await runAnalyze(toRetry.text, toRetry.channel);
      } else if (textInput && textInput.value.trim()) {
        // Retry if user already had text ready and permission failed earlier
        const hasError = resultArea && !resultArea.classList.contains("hidden") && resultArea.textContent.includes("NEEDS PERMISSION");
        if (hasError) {
          await runAnalyze();
        }
      }
    }

    async function prefillFromActiveTab() {
      if (!chromeApi || !chromeApi.tabs || typeof chromeApi.tabs.query !== "function") return;
      try {
        const tabs = await chromeApi.tabs.query({ active: true, currentWindow: true });
        const tab = Array.isArray(tabs) ? tabs[0] : null;
        if (!tab) return;

        if (channelSelect) {
          channelSelect.value = selectChannelForUrl(tab.url || "");
        }

        if (
          tab.id != null &&
          !bg.isRestrictedUrl(tab.url || "") &&
          chromeApi.scripting &&
          typeof chromeApi.scripting.executeScript === "function"
        ) {
          try {
            const res = await chromeApi.scripting.executeScript({
              target: { tabId: tab.id },
              func: readPageSelectionInTab,
            });
            const selText = Array.isArray(res) && res[0] ? res[0].result : "";
            if (typeof selText === "string" && selText.trim() && textInput && !textInput.value.trim()) {
              textInput.value = bg.sanitizeAndPrepareText(selText);
            }
          } catch {
            // Ignore restricted/protected tab selection read errors
          }
        }
      } catch {
        // Ignore tab query errors
      }
    }

    async function checkPendingSessionVerdict() {
      const session = chromeApi && chromeApi.storage && chromeApi.storage.session;
      if (!session || typeof session.get !== "function") return;
      try {
        const data = await session.get("pauseLatestVerdict");
        const latest = data && data.pauseLatestVerdict;
        if (!latest || !latest.pendingPopupDisplay) return;

        if (latest.status === "done" && latest.analysis) {
          renderInlineResult(latest.analysis, "");
        } else if (latest.status === "error") {
          renderInlineError({ errorCode: latest.errorCode, error: latest.error });
        }

        await session.set({
          pauseLatestVerdict: Object.assign({}, latest, { pendingPopupDisplay: false }),
        });

        if (chromeApi.action && typeof chromeApi.action.setBadgeText === "function") {
          await chromeApi.action.setBadgeText({ text: "" });
        }
        if (chromeApi.action && typeof chromeApi.action.setTitle === "function") {
          await chromeApi.action.setTitle({ title: "PAUSE Scam Check" });
        }
      } catch {
        // Ignore
      }
    }

    if (optionsLink) {
      optionsLink.addEventListener("click", (e) => {
        e.preventDefault();
        if (chromeApi && chromeApi.runtime && chromeApi.runtime.openOptionsPage) {
          chromeApi.runtime.openOptionsPage();
        }
      });
    }

    if (allowBtn) {
      allowBtn.addEventListener("click", handleAllowAccessClick);
    }

    if (analyzeBtn) {
      analyzeBtn.addEventListener("click", () => runAnalyze());
    }

    const readyPromise = Promise.all([
      refreshStatus(),
      prefillFromActiveTab(),
      checkPendingSessionVerdict(),
    ]);

    return {
      readyPromise,
      refreshStatus,
      runAnalyze,
      handleAllowAccessClick,
      clearResultAndInput,
      getPendingCheck: () => pendingCheck,
    };
  }

  if (typeof document !== "undefined" && document.getElementById("popup-text")) {
    document.addEventListener("DOMContentLoaded", () => {
      initPopupController();
    });
  }

  return {
    selectChannelForUrl,
    initPopupController,
  };
});
