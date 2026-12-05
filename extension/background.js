/**
 * PAUSE — Manifest V3 Background Service Worker & API Gateway.
 *
 * All backend requests flow through here (content scripts never call the API directly).
 * Never logs message content and never stores raw message text persistently.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseBackground = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_API_URL = "http://localhost:8000";
  const MENU_ID = "pause-check-selection";
  const REQUEST_TIMEOUT_MS = 20000;
  const MAX_TEXT_LENGTH = 4000;
  const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

  function sanitizeAndPrepareText(rawText, maxLength = MAX_TEXT_LENGTH) {
    if (typeof rawText !== "string") return "";
    const cleaned = rawText
      .replace(CONTROL_CHARS_RE, " ")
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t\f\v]+/g, " ")
      .replace(/ *\n */g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!cleaned) return "";
    return cleaned.length > maxLength ? cleaned.slice(0, maxLength).trim() : cleaned;
  }

  /**
   * Build a Chrome MV3 match pattern from a backend URL.
   * Match patterns ignore ports, so originPattern MUST be protocol + "//" + hostname + "/*".
   */
  function buildOriginPattern(rawUrl) {
    if (typeof rawUrl !== "string" || !rawUrl.trim()) {
      return { valid: false, error: "Invalid API address." };
    }
    let parsed;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      return { valid: false, error: "Invalid API address." };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { valid: false, error: "Invalid API address. Use http:// or https://." };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, error: "Invalid API address. Remove username or password." };
    }
    if (!parsed.hostname) {
      return { valid: false, error: "Invalid API address." };
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    const cleanBase = parsed.origin + (cleanPath && cleanPath !== "/" ? cleanPath : "");
    const originPattern = `${parsed.protocol}//${parsed.hostname}/*`;
    return {
      valid: true,
      url: cleanBase,
      origin: parsed.origin,
      hostname: parsed.hostname,
      originPattern,
    };
  }

  function validateApiUrl(rawUrl) {
    return buildOriginPattern(rawUrl);
  }

  function formatErrorCause(errorCode, apiUrl, httpStatus) {
    const target = apiUrl || DEFAULT_API_URL;
    switch (errorCode) {
      case "permission_required":
        return `PAUSE needs access to ${target}. Click Allow access to continue.`;
      case "server_unreachable":
        return `Pause server is not running at ${target}. Start it or change the address in Options.`;
      case "http_error":
        return httpStatus
          ? `Pause server at ${target} returned an error (HTTP ${httpStatus}). Try again or check the server.`
          : `Pause server at ${target} returned an error. Try again or check the server.`;
      case "timeout":
        return `Pause server at ${target} took too long to reply. Please try again.`;
      case "invalid_url":
        return "Invalid API address. Check the server address in Options.";
      case "bad_json":
      case "invalid_response":
        return `Pause server at ${target} sent an unexpected reply. Check the server address in Options.`;
      case "empty_text":
        return "Please select or enter a message first.";
      default:
        return `Pause server is not running at ${target}. Start it or change the address in Options.`;
    }
  }

  function buildAnalyzePayload(msg) {
    const channel = typeof msg.channel === "string" && msg.channel.trim() ? msg.channel.trim() : "other";
    const text = sanitizeAndPrepareText(msg.text || "");
    if (!text) return null;

    const payload = { text, channel };
    // Data minimisation: WhatsApp NEVER includes sender/contact info
    if (channel === "gmail" || channel === "email") {
      if (typeof msg.sender === "string" && msg.sender.trim()) {
        payload.sender = sanitizeAndPrepareText(msg.sender, 160);
      }
    }
    return payload;
  }

  function detectChannelFromUrl(tabUrl) {
    if (!tabUrl) return "other";
    const lower = String(tabUrl).toLowerCase();
    if (lower.includes("web.whatsapp.com")) return "whatsapp";
    if (lower.includes("mail.google.com")) return "gmail";
    return "other";
  }

  function isRestrictedUrl(tabUrl) {
    if (!tabUrl) return true;
    const lower = String(tabUrl).toLowerCase();
    return (
      lower.startsWith("chrome://") ||
      lower.startsWith("chrome-extension://") ||
      lower.startsWith("edge://") ||
      lower.startsWith("about:") ||
      lower.startsWith("view-source:") ||
      lower.startsWith("https://chrome.google.com/webstore") ||
      lower.startsWith("https://chromewebstore.google.com") ||
      /\.pdf(?:[?#]|$)/i.test(lower)
    );
  }

  async function readSettings(storageApi) {
    const store = storageApi || (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync);
    if (!store) return { backendUrl: DEFAULT_API_URL, gmailAutoCheck: false };
    const data = await store.get({ backendUrl: DEFAULT_API_URL, gmailAutoCheck: false });
    return {
      backendUrl: (data.backendUrl || DEFAULT_API_URL).replace(/\/+$/, ""),
      gmailAutoCheck: Boolean(data.gmailAutoCheck),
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
      const resp = await fetchWithTimeout(
        fetchFn,
        `${urlCheck.url}/api/analyze`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        d.timeoutMs || REQUEST_TIMEOUT_MS
      );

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
        performAnalyze(message).then(sendResponse);
        return true;
      }

      if (message.type === "TEST_CONNECTION") {
        performHealthCheck(message.backendUrl).then(sendResponse);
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
