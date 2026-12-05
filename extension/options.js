"use strict";

const DEFAULT_API_URL = "http://localhost:8000";

function getValidator() {
  if (globalThis.PauseBackground && typeof globalThis.PauseBackground.validateApiUrl === "function") {
    return globalThis.PauseBackground.validateApiUrl;
  }
  return function fallbackValidate(rawUrl) {
    try {
      const u = new URL(String(rawUrl || "").trim());
      if ((u.protocol !== "http:" && u.protocol !== "https:") || u.username || u.password) {
        return { valid: false, error: "Invalid API address." };
      }
      return {
        valid: true,
        url: u.origin + u.pathname.replace(/\/+$/, ""),
        origin: u.origin,
        originPattern: `${u.origin}/*`,
      };
    } catch {
      return { valid: false, error: "Invalid API address." };
    }
  };
}

document.addEventListener("DOMContentLoaded", async () => {
  const input = document.getElementById("backend-url");
  const saveBtn = document.getElementById("save-btn");
  const testBtn = document.getElementById("test-btn");
  const resetBtn = document.getElementById("reset-btn");
  const statusEl = document.getElementById("conn-status-box");
  const autoCheckBox = document.getElementById("gmail-autocheck");
  const validateApiUrl = getValidator();

  const stored = await chrome.storage.sync.get({
    backendUrl: DEFAULT_API_URL,
    gmailAutoCheck: false,
  });
  input.value = stored.backendUrl || DEFAULT_API_URL;
  autoCheckBox.checked = Boolean(stored.gmailAutoCheck);

  autoCheckBox.addEventListener("change", async () => {
    await chrome.storage.sync.set({ gmailAutoCheck: Boolean(autoCheckBox.checked) });
    statusEl.textContent = autoCheckBox.checked
      ? "Auto-check emails I open is now ON."
      : "Auto-check emails I open is now OFF.";
  });

  async function requestOriginPermission(originPattern) {
    if (!chrome.permissions || typeof chrome.permissions.request !== "function") {
      return true;
    }
    try {
      const already = await chrome.permissions.contains({ origins: [originPattern] });
      if (already) return true;
      return await chrome.permissions.request({ origins: [originPattern] });
    } catch {
      return false;
    }
  }

  saveBtn.addEventListener("click", async () => {
    const check = validateApiUrl(input.value);
    if (!check.valid) {
      statusEl.textContent = "Invalid API address.";
      return;
    }

    const granted = await requestOriginPermission(check.originPattern);
    if (!granted) {
      statusEl.textContent = "Permission required. Address was not saved.";
      return;
    }

    await chrome.storage.sync.set({ backendUrl: check.url });
    input.value = check.url;
    statusEl.textContent = `Saved ${check.url}. Click Test connection to check the server.`;
  });

  testBtn.addEventListener("click", async () => {
    const check = validateApiUrl(input.value);
    if (!check.valid) {
      statusEl.textContent = "Invalid API address.";
      return;
    }

    const granted = await requestOriginPermission(check.originPattern);
    if (!granted) {
      statusEl.textContent = "Permission required.";
      return;
    }

    statusEl.textContent = "Testing connection...";
    chrome.runtime.sendMessage({ type: "TEST_CONNECTION", backendUrl: check.url }, (resp) => {
      if (chrome.runtime.lastError || !resp) {
        statusEl.textContent = "Could not connect.";
        return;
      }
      if (resp.status === "connected") {
        statusEl.textContent = "Connected.";
      } else if (resp.status === "permission_required") {
        statusEl.textContent = "Permission required.";
      } else if (resp.status === "invalid_url") {
        statusEl.textContent = "Invalid API address.";
      } else {
        statusEl.textContent = "Could not connect.";
      }
    });
  });

  resetBtn.addEventListener("click", async () => {
    input.value = DEFAULT_API_URL;
    const check = validateApiUrl(DEFAULT_API_URL);
    if (check.valid) {
      await requestOriginPermission(check.originPattern);
    }
    await chrome.storage.sync.set({ backendUrl: DEFAULT_API_URL });
    statusEl.textContent = `Reset to ${DEFAULT_API_URL}.`;
  });
});
