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

  function validateApiUrl(rawUrl) {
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
    const cleanBase = parsed.origin + parsed.pathname.replace(/\/+$/, "");
    return {
      valid: true,
      url: cleanBase,
      origin: parsed.origin,
      originPattern: `${parsed.origin}/*`,
    };
  }

  function buildAnalyzePayload(msg) {
    const channel = typeof msg.channel === "string" && msg.channel.trim() ? msg.channel.trim() : "website";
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
    if (!tabUrl) return "website";
    const lower = String(tabUrl).toLowerCase();
    if (lower.includes("web.whatsapp.com")) return "whatsapp";
    if (lower.includes("mail.google.com")) return "gmail";
    if (lower.includes("outlook.")) return "email";
    if (lower.includes("instagram.com") || lower.includes("t.me") || lower.includes("web.telegram.org")) {
      return "social_media";
    }
    return "website";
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
    if (!perms || typeof perms.contains !== "function") return true;
    try {
      return await perms.contains({ origins: [originPattern] });
    } catch {
      return false;
    }
  }

  async function saveSessionVerdict(verdictObj, sessionStorageApi) {
    const session = sessionStorageApi || (typeof chrome !== "undefined" && chrome.storage && chrome.storage.session);
    if (!session || typeof session.set !== "function") return;
    // Never store raw message text; store only the verdict payload for the current browser session
    await session.set({
      pauseLatestVerdict: {
        status: verdictObj.status,
        channel: verdictObj.channel,
        analysis: verdictObj.analysis || null,
        error: verdictObj.error || null,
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
      return { ok: false, errorCode: "empty_text", error: "Please select or enter a message first." };
    }

    const settings = d.settings || (await readSettings(d.syncStorage));
    const urlCheck = validateApiUrl(settings.backendUrl || DEFAULT_API_URL);
    if (!urlCheck.valid) {
      return { ok: false, errorCode: "invalid_url", error: urlCheck.error };
    }

    const permitted = await hasOriginPermission(urlCheck.originPattern, d.permissionsApi);
    if (!permitted) {
      return {
        ok: false,
        errorCode: "permission_required",
        error: "Could not reach PAUSE. Check the address and grant permission in settings.",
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
        return {
          ok: false,
          errorCode: "http_error",
          error: "Could not reach PAUSE. Check the address in settings.",
        };
      }

      let data;
      try {
        data = await resp.json();
      } catch {
        return {
          ok: false,
          errorCode: "bad_json",
          error: "Could not reach PAUSE. The server sent an unexpected reply.",
        };
      }

      if (!data || typeof data !== "object" || typeof data.verdict !== "string") {
        return {
          ok: false,
          errorCode: "invalid_response",
          error: "Could not reach PAUSE. The server sent an incomplete reply.",
        };
      }

      await saveSessionVerdict({ status: "done", channel: payload.channel, analysis: data }, d.sessionStorage);
      return { ok: true, analysis: data, channel: payload.channel };
    } catch (err) {
      const isTimeout = err && err.name === "AbortError";
      await saveSessionVerdict(
        {
          status: "error",
          channel: payload.channel,
          error: isTimeout
            ? "PAUSE took too long to reply. Please try again."
            : "Could not reach PAUSE. Check the address in settings.",
        },
        d.sessionStorage
      );
      return {
        ok: false,
        errorCode: isTimeout ? "timeout" : "network_error",
        error: isTimeout
          ? "PAUSE took too long to reply. Please try again."
          : "Could not reach PAUSE. Check the address in settings.",
      };
    }
  }

  async function performHealthCheck(rawUrl, deps) {
    const d = deps || {};
    const fetchFn = d.fetchFn || globalThis.fetch;
    const settings = !rawUrl ? await readSettings(d.syncStorage) : null;
    const targetUrl = rawUrl || settings.backendUrl;
    const urlCheck = validateApiUrl(targetUrl);
    if (!urlCheck.valid) {
      return { ok: false, status: "invalid_url", message: "Invalid API address." };
    }

    const permitted = await hasOriginPermission(urlCheck.originPattern, d.permissionsApi);
    if (!permitted) {
      return { ok: false, status: "permission_required", message: "Permission required." };
    }

    try {
      const resp = await fetchWithTimeout(
        fetchFn,
        `${urlCheck.url}/healthz`,
        { method: "GET" },
        d.timeoutMs || 10000
      );
      if (!resp.ok) {
        return { ok: false, status: "unreachable", message: "Could not connect." };
      }
      const data = await resp.json().catch(() => null);
      if (!data || data.status !== "ok") {
        return { ok: false, status: "unreachable", message: "Could not connect." };
      }
      return { ok: true, status: "connected", message: "Connected.", health: data };
    } catch {
      return { ok: false, status: "unreachable", message: "Could not connect." };
    }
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
        const selectedText = sanitizeAndPrepareText(info.selectionText || "");
        if (!selectedText) return;

        const channel = detectChannelFromUrl(tab ? tab.url : "");
        await saveSessionVerdict({ status: "loading", channel });

        if (chrome.windows && chrome.windows.create) {
          chrome.windows.create({
            url: chrome.runtime.getURL("result.html"),
            type: "popup",
            width: 500,
            height: 660,
          });
        }

        await performAnalyze({ text: selectedText, channel });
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

      if (message.type === "OPEN_FULL_RESULT") {
        if (chrome.windows && chrome.windows.create) {
          chrome.windows.create({
            url: chrome.runtime.getURL("result.html"),
            type: "popup",
            width: 500,
            height: 660,
          });
        }
        sendResponse({ ok: true });
        return false;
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
    validateApiUrl,
    buildAnalyzePayload,
    detectChannelFromUrl,
    performAnalyze,
    performHealthCheck,
  };
});
