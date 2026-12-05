/**
 * PAUSE — Pure shared constants, URL/permission builders, and error-cause helpers.
 * Safe to load in service workers, popup, options, and Node unit tests (zero side effects).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseShared = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_API_URL = "http://localhost:8000";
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

  return {
    DEFAULT_API_URL,
    REQUEST_TIMEOUT_MS,
    MAX_TEXT_LENGTH,
    sanitizeAndPrepareText,
    buildOriginPattern,
    validateApiUrl,
    formatErrorCause,
    buildAnalyzePayload,
    detectChannelFromUrl,
    isRestrictedUrl,
  };
});
