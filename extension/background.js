/**
 * PAUSE — Manifest V3 Background Service Worker & API Gateway.
 *
 * All backend requests flow through here (content scripts never call the API directly).
 * Never logs message content and never stores raw message text persistently.
 */
if (typeof importScripts === "function" && !globalThis.PauseShared) {
  try {
    importScripts("shared.js");
  } catch {
    // Fallback if already loaded or running outside service worker
  }
}

(function (root, factory) {
  const shared =
    root.PauseShared || (typeof require === "function" ? require("./shared.js") : null);
  const api = factory(shared);
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseBackground = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (shared) {
  "use strict";

  const MENU_ID = "pause-check-selection";
  const {
    DEFAULT_API_URL,
    MAX_TEXT_LENGTH,
    REQUEST_TIMEOUT_MS,
    sanitizeAndPrepareText,
    buildOriginPattern,
    validateApiUrl,
    formatErrorCause,
    buildAnalyzePayload,
    detectChannelFromUrl,
    isRestrictedUrl,
  } = shared;

  async function readSettings(storageApi) {
    const store = storageApi || (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync);
    if (!store) {
      return {
        backendUrl: DEFAULT_API_URL,
        gmailAutoCheck: false,
        allowExternalAi: false,
        allowUrlReputation: false,
      };
    }
    const data = await store.get({
      backendUrl: DEFAULT_API_URL,
      gmailAutoCheck: false,
      allowExternalAi: false,
      allowUrlReputation: false,
    });
    return {
      backendUrl: (data.backendUrl || DEFAULT_API_URL).replace(/\/+$/, ""),
      gmailAutoCheck: Boolean(data.gmailAutoCheck),
      allowExternalAi: Boolean(data.allowExternalAi),
      allowUrlReputation: Boolean(data.allowUrlReputation),
    };
  }

  async function hasOriginPermission(originPattern, permissionsApi) {
    const perms = permissionsApi || (typeof chrome !== "undefined" && chrome.permissions);
    if (!perms || typeof perms.contains !== "function") return false;
    try {
      return await perms.contains({ origins: [originPattern] });
    } catch {
      return false;
    }
  }

  async function saveSessionVerdict(verdictObj, sessionStorageApi) {
    const session = sessionStorageApi || (typeof chrome !== "undefined" && chrome.storage && chrome.storage.session);
    if (!session || typeof session.set !== "function") return;
    // Never store raw message text; store only the latest verdict for the current browser session
    await session.set({
      pauseLatestVerdict: {
        status: verdictObj.status,
        channel: verdictObj.channel || "other",
        analysis: verdictObj.analysis || null,
        errorCode: verdictObj.errorCode || null,
        error: verdictObj.error || null,
        apiUrl: verdictObj.apiUrl || null,
        originPattern: verdictObj.originPattern || null,
        pendingPopupDisplay: Boolean(verdictObj.pendingPopupDisplay),
        updatedAt: Date.now(),
      },
    });
  }

  async function fetchWithTimeout(fetchFn, url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetchFn(url, Object.assign({}, options, { signal: controller.signal }));
    } finally {
      clearTimeout(timer);
    }
  }

  async function performAnalyze(msg, deps) {
    const d = deps || {};
    const fetchFn = d.fetchFn || globalThis.fetch;
    const payload = buildAnalyzePayload(msg);
    if (!payload) {
      return {
        ok: false,
        errorCode: "empty_text",
        error: formatErrorCause("empty_text"),
      };
    }

    const settings = d.settings || (await readSettings(d.syncStorage));
    payload.allow_external_ai = Boolean(settings.allowExternalAi);
    payload.allow_url_reputation = Boolean(settings.allowUrlReputation);
    const urlCheck = buildOriginPattern(settings.backendUrl || DEFAULT_API_URL);
    if (!urlCheck.valid) {
      return {
        ok: false,
        errorCode: "invalid_url",
        error: formatErrorCause("invalid_url", settings.backendUrl),
      };
    }

    const permitted = await hasOriginPermission(urlCheck.originPattern, d.permissionsApi);
    if (!permitted) {
      const errMsg = formatErrorCause("permission_required", urlCheck.url);
      return {
        ok: false,
        errorCode: "permission_required",
        error: errMsg,
        apiUrl: urlCheck.url,
        originPattern: urlCheck.originPattern,
      };
    }

    try {
      let resp = await fetchWithTimeout(
        fetchFn,
        `${urlCheck.url}/api/analyze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        d.timeoutMs || REQUEST_TIMEOUT_MS
      );

      // Compatibility fallback: older running backends accept "email" instead of "gmail"
      if (resp.status === 422 && payload.channel === "gmail") {
        const fallbackPayload = Object.assign({}, payload, { channel: "email" });
        resp = await fetchWithTimeout(
          fetchFn,
          `${urlCheck.url}/api/analyze`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(fallbackPayload),
          },
          d.timeoutMs || REQUEST_TIMEOUT_MS
        );
      }

      if (!resp.ok) {
        const errMsg = formatErrorCause("http_error", urlCheck.url, resp.status);
        return {
          ok: false,
          errorCode: "http_error",
          httpStatus: resp.status,
          error: errMsg,
          apiUrl: urlCheck.url,
          originPattern: urlCheck.originPattern,
        };
      }

      let data;
      try {
        data = await resp.json();
      } catch {
        return {
          ok: false,
          errorCode: "bad_json",
          error: formatErrorCause("bad_json", urlCheck.url),
          apiUrl: urlCheck.url,
          originPattern: urlCheck.originPattern,
        };
      }

      if (!data || typeof data !== "object" || typeof data.verdict !== "string") {
        return {
          ok: false,
          errorCode: "invalid_response",
          error: formatErrorCause("invalid_response", urlCheck.url),
          apiUrl: urlCheck.url,
          originPattern: urlCheck.originPattern,
        };
      }

      await saveSessionVerdict(
        {
          status: "done",
          channel: payload.channel,
          analysis: data,
          apiUrl: urlCheck.url,
          originPattern: urlCheck.originPattern,
        },
        d.sessionStorage
      );
      return {
        ok: true,
        analysis: data,
        channel: payload.channel,
        apiUrl: urlCheck.url,
        originPattern: urlCheck.originPattern,
      };
    } catch (err) {
      const isTimeout = err && err.name === "AbortError";
      const code = isTimeout ? "timeout" : "server_unreachable";
      const errMsg = formatErrorCause(code, urlCheck.url);
      await saveSessionVerdict(
        {
          status: "error",
          channel: payload.channel,
          errorCode: code,
          error: errMsg,
          apiUrl: urlCheck.url,
          originPattern: urlCheck.originPattern,
        },
        d.sessionStorage
      );
      return {
        ok: false,
        errorCode: code,
        error: errMsg,
        apiUrl: urlCheck.url,
        originPattern: urlCheck.originPattern,
      };
    }
  }

  async function performHealthCheck(rawUrl, deps) {
    const d = deps || {};
    const fetchFn = d.fetchFn || globalThis.fetch;
    const settings = !rawUrl ? await readSettings(d.syncStorage) : null;
    const targetUrl = rawUrl || settings.backendUrl;
    const urlCheck = buildOriginPattern(targetUrl);
    if (!urlCheck.valid) {
      return {
        ok: false,
        status: "invalid_url",
        message: "Invalid API address.",
        error: formatErrorCause("invalid_url", targetUrl),
      };
    }

    const permitted = await hasOriginPermission(urlCheck.originPattern, d.permissionsApi);
    if (!permitted) {
      return {
        ok: false,
        status: "permission_required",
        message: "Needs permission.",
        error: formatErrorCause("permission_required", urlCheck.url),
        apiUrl: urlCheck.url,
        originPattern: urlCheck.originPattern,
      };
    }

    try {
      const resp = await fetchWithTimeout(
        fetchFn,
        `${urlCheck.url}/healthz`,
        { method: "GET" },
        d.timeoutMs || 10000
      );
      if (!resp.ok) {
        return {
          ok: false,
          status: "http_error",
          httpStatus: resp.status,
          message: "Server error.",
          error: formatErrorCause("http_error", urlCheck.url, resp.status),
          apiUrl: urlCheck.url,
          originPattern: urlCheck.originPattern,
        };
      }
      const data = await resp.json().catch(() => null);
      if (!data || data.status !== "ok") {
        return {
          ok: false,
          status: "bad_json",
          message: "Unexpected server reply.",
          error: formatErrorCause("bad_json", urlCheck.url),
          apiUrl: urlCheck.url,
          originPattern: urlCheck.originPattern,
        };
      }
      return {
        ok: true,
        status: "connected",
        message: "Connected.",
        apiUrl: urlCheck.url,
        originPattern: urlCheck.originPattern,
        health: data,
      };
    } catch (err) {
      const isTimeout = err && err.name === "AbortError";
      const code = isTimeout ? "timeout" : "server_unreachable";
      return {
        ok: false,
        status: code,
        message: isTimeout ? "Timed out." : "Server not reachable.",
        error: formatErrorCause(code, urlCheck.url),
        apiUrl: urlCheck.url,
        originPattern: urlCheck.originPattern,
      };
    }
  }

  function renderInjectedInPage(resultPayload, selectedText) {
    try {
      const ui = globalThis.PauseUI;
      if (!ui) return false;
      let anchorRect = null;
      const sel = typeof window.getSelection === "function" ? window.getSelection() : null;
      if (sel && sel.rangeCount > 0) {
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        if (rect && (rect.width > 0 || rect.height > 0)) {
          anchorRect = {
            top: rect.top,
            right: rect.right,
            bottom: rect.bottom,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          };
        }
      }
      const openOpts = () => {
        try {
          chrome.runtime.sendMessage({ type: "OPEN_OPTIONS" });
        } catch {
          // Ignore
        }
      };
      if (resultPayload && resultPayload.ok) {
        ui.showResultCard(document, resultPayload.analysis, selectedText, {
          anchorRect,
          onFixAccess: openOpts,
        });
      } else {
        ui.showErrorCard(
          document,
          (resultPayload && resultPayload.error) || "Could not check this text.",
          {
            anchorRect,
            errorCode: resultPayload && resultPayload.errorCode,
            onFixAccess: openOpts,
          }
        );
      }
      return true;
    } catch {
      return false;
    }
  }

  async function showBadgeFallback(result, actionApi) {
    const action = actionApi || (typeof chrome !== "undefined" && chrome.action);
    if (!action) return;
    try {
      const badge = result && result.ok
        ? (result.analysis.verdict === "likely_scam" ? "!" : "OK")
        : "!";
      if (typeof action.setBadgeText === "function") {
        await action.setBadgeText({ text: badge });
      }
      if (typeof action.setBadgeBackgroundColor === "function") {
        const color = result && result.ok && result.analysis.verdict === "looks_ok" ? "#059669" : "#dc2626";
        await action.setBadgeBackgroundColor({ color });
      }
      if (typeof action.setTitle === "function") {
        await action.setTitle({ title: "Click the PAUSE icon to see the result" });
      }
    } catch {
      // Ignore badge failures
    }
  }

  async function handleContextMenuSelection(selectedText, tab, deps) {
    const d = deps || {};
    const scriptingApi = d.scriptingApi || (typeof chrome !== "undefined" && chrome.scripting);
    const actionApi = d.actionApi || (typeof chrome !== "undefined" && chrome.action);
    const sessionStorage = d.sessionStorage || (typeof chrome !== "undefined" && chrome.storage && chrome.storage.session);

    const cleanText = sanitizeAndPrepareText(selectedText || "");
    if (!cleanText) return { ok: false, errorCode: "empty_text" };

    const tabUrl = tab ? tab.url : "";
    const channel = detectChannelFromUrl(tabUrl);
    const result = await performAnalyze({ text: cleanText, channel }, d);

    let injected = false;
    if (tab && tab.id != null && !isRestrictedUrl(tabUrl) && scriptingApi && typeof scriptingApi.executeScript === "function") {
      try {
        await scriptingApi.executeScript({
          target: { tabId: tab.id },
          files: ["render.js", "ui.js"],
        });
        const execRes = await scriptingApi.executeScript({
          target: { tabId: tab.id },
          func: renderInjectedInPage,
          args: [result, cleanText],
        });
        injected = Array.isArray(execRes) && Boolean(execRes[0] && execRes[0].result);
      } catch {
        injected = false;
      }
    }

    if (!injected) {
      await saveSessionVerdict(
        {
          status: result.ok ? "done" : "error",
          channel,
          analysis: result.ok ? result.analysis : null,
          errorCode: result.ok ? null : result.errorCode,
          error: result.ok ? null : result.error,
          apiUrl: result.apiUrl || null,
          originPattern: result.originPattern || null,
          pendingPopupDisplay: true,
        },
        sessionStorage
      );

      let opened = false;
      if (actionApi && typeof actionApi.openPopup === "function") {
        try {
          await actionApi.openPopup();
          opened = true;
        } catch {
          opened = false;
        }
      }
      if (!opened) {
        await showBadgeFallback(result, actionApi);
      }
    }

    return { ok: result.ok, injected, result };
  }

  function registerChromeListeners() {
    // Only attach listeners inside the service worker (never in popup/options DOM contexts)
    if (typeof document !== "undefined") return;
    if (typeof chrome === "undefined" || !chrome.runtime) return;

    if (chrome.runtime.onInstalled) {
      chrome.runtime.onInstalled.addListener(() => {
        if (chrome.contextMenus) {
          chrome.contextMenus.removeAll(() => {
            chrome.contextMenus.create({
              id: MENU_ID,
              title: "Check with PAUSE",
              contexts: ["selection"],
            });
          });
        }
      });
    }

    if (chrome.contextMenus && chrome.contextMenus.onClicked) {
      chrome.contextMenus.onClicked.addListener(async (info, tab) => {
        if (info.menuItemId !== MENU_ID) return;
        await handleContextMenuSelection(info.selectionText || "", tab);
      });
    }

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== "object") return false;

      if (message.type === "ANALYZE") {
        performAnalyze(message)
          .then(sendResponse)
          .catch(() =>
            sendResponse({
              ok: false,
              errorCode: "server_unreachable",
              error: formatErrorCause("server_unreachable", DEFAULT_API_URL),
            })
          );
        return true;
      }

      if (message.type === "TEST_CONNECTION") {
        performHealthCheck(message.backendUrl)
          .then(sendResponse)
          .catch(() =>
            sendResponse({
              ok: false,
              status: "server_unreachable",
              error: formatErrorCause("server_unreachable", message.backendUrl || DEFAULT_API_URL),
            })
          );
        return true;
      }

      if (message.type === "OPEN_OPTIONS") {
        if (chrome.runtime.openOptionsPage) {
          chrome.runtime.openOptionsPage();
        }
        sendResponse({ ok: true });
        return false;
      }

      return false;
    });
  }

  registerChromeListeners();

  return {
    DEFAULT_API_URL,
    MAX_TEXT_LENGTH,
    REQUEST_TIMEOUT_MS,
    sanitizeAndPrepareText,
    buildOriginPattern,
    validateApiUrl,
    formatErrorCause,
    buildAnalyzePayload,
    detectChannelFromUrl,
    isRestrictedUrl,
    performAnalyze,
    performHealthCheck,
    handleContextMenuSelection,
    showBadgeFallback,
  };
});
