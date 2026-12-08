/**
 * PAUSE — Extension Options Page Controller.
 *
 * - Save validates URL, requests optional host permission (portless pattern) in the
 *   same click gesture, stores the URL only if granted, and automatically runs
 *   Test connection with aria-live status feedback next to the button.
 * - Shows a 44px "Allow access" button whenever access is missing.
 */
(function (root, factory) {
  const api = factory(
    root.PauseShared || root.PauseBackground || (typeof require === "function" ? require("./shared.js") : null)
  );
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.PauseOptions = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (sharedModule) {
  "use strict";

  function getBg() {
    return sharedModule || globalThis.PauseShared || globalThis.PauseBackground;
  }

  function initOptionsController(customEnv) {
    const env = customEnv || {};
    const doc = env.document || (typeof document !== "undefined" ? document : null);
    const chromeApi = env.chrome || (typeof chrome !== "undefined" ? chrome : null);
    const bg = env.bg || getBg();

    if (!doc || !bg) return null;

    const input = doc.getElementById("backend-url");
    const saveBtn = doc.getElementById("save-btn");
    const testBtn = doc.getElementById("test-btn");
    const allowBtn = doc.getElementById("allow-access-btn");
    const resetBtn = doc.getElementById("reset-btn");
    const statusEl = doc.getElementById("conn-status-box");
    const autoCheckBox = doc.getElementById("gmail-autocheck");
    const waAutoCheckBox = doc.getElementById("whatsapp-autocheck");
    const urlRepBox = doc.getElementById("allow-url-reputation");
    const extAiBox = doc.getElementById("allow-external-ai");

    async function checkPermission(originPattern) {
      if (!chromeApi || !chromeApi.permissions || typeof chromeApi.permissions.contains !== "function") {
        return false;
      }
      try {
        return await chromeApi.permissions.contains({ origins: [originPattern] });
      } catch {
        return false;
      }
    }

    async function requestOriginPermission(originPattern) {
      if (!chromeApi || !chromeApi.permissions || typeof chromeApi.permissions.request !== "function") {
        return false;
      }
      try {
        const already = await checkPermission(originPattern);
        if (already) return true;
        return await chromeApi.permissions.request({ origins: [originPattern] });
      } catch {
        return false;
      }
    }

    async function updateAllowButtonVisibility() {
      if (!allowBtn) return;
      const check = bg.buildOriginPattern(input.value);
      if (!check.valid) {
        allowBtn.classList.add("hidden");
        return;
      }
      const permitted = await checkPermission(check.originPattern);
      allowBtn.classList.toggle("hidden", permitted);
    }

    function sendTestConnection(urlToTest) {
      return new Promise((resolve) => {
        if (!chromeApi || !chromeApi.runtime || typeof chromeApi.runtime.sendMessage !== "function") {
          resolve({ status: "server_unreachable" });
          return;
        }
        try {
          const maybePromise = chromeApi.runtime.sendMessage(
            { type: "TEST_CONNECTION", backendUrl: urlToTest },
            (resp) => {
              if (chromeApi.runtime.lastError || !resp) {
                resolve({ status: "server_unreachable" });
                return;
              }
              resolve(resp);
            }
          );
          if (maybePromise && typeof maybePromise.then === "function") {
            maybePromise.then(resolve).catch(() => resolve({ status: "server_unreachable" }));
          }
        } catch {
          resolve({ status: "server_unreachable" });
        }
      });
    }

    async function runTestConnection(urlOverride) {
      const check = bg.buildOriginPattern(urlOverride || input.value);
      if (!check.valid) {
        statusEl.textContent = "Invalid API address.";
        return;
      }

      const permitted = await checkPermission(check.originPattern);
      if (!permitted) {
        if (allowBtn) allowBtn.classList.remove("hidden");
        statusEl.textContent = "Permission required. Click Allow access.";
        return;
      }

      if (allowBtn) allowBtn.classList.add("hidden");
      statusEl.textContent = "Testing connection...";
      const resp = await sendTestConnection(check.url);

      if (resp.status === "connected") {
        statusEl.textContent = "Connected.";
      } else if (resp.status === "permission_required") {
        if (allowBtn) allowBtn.classList.remove("hidden");
        statusEl.textContent = "Permission required.";
      } else if (resp.status === "invalid_url") {
        statusEl.textContent = "Invalid API address.";
      } else if (resp.status === "timeout") {
        statusEl.textContent = `Pause server at ${check.url} took too long to reply.`;
      } else if (resp.status === "http_error") {
        statusEl.textContent = resp.error || "Server returned an error.";
      } else {
        statusEl.textContent = `Pause server is not running at ${check.url}.`;
      }
    }

    async function handleSave() {
      const check = bg.buildOriginPattern(input.value);
      if (!check.valid) {
        statusEl.textContent = "Invalid API address.";
        return;
      }

      const granted = await requestOriginPermission(check.originPattern);
      if (!granted) {
        if (allowBtn) allowBtn.classList.remove("hidden");
        statusEl.textContent = "Permission required. Address was not saved.";
        return;
      }

      if (allowBtn) allowBtn.classList.add("hidden");
      if (chromeApi && chromeApi.storage && chromeApi.storage.sync) {
        await chromeApi.storage.sync.set({ backendUrl: check.url });
      }
      input.value = check.url;
      await runTestConnection(check.url);
    }

    async function handleAllowAccess() {
      const check = bg.buildOriginPattern(input.value);
      if (!check.valid) {
        statusEl.textContent = "Invalid API address.";
        return;
      }
      const granted = await requestOriginPermission(check.originPattern);
      if (!granted) {
        statusEl.textContent = "Permission required.";
        return;
      }
      if (allowBtn) allowBtn.classList.add("hidden");
      await runTestConnection(check.url);
    }

    async function handleReset() {
      input.value = bg.DEFAULT_API_URL;
      await handleSave();
    }

    async function loadInitial() {
      if (chromeApi && chromeApi.storage && chromeApi.storage.sync) {
        const stored = await chromeApi.storage.sync.get({
          backendUrl: bg.DEFAULT_API_URL,
          gmailAutoCheck: true,
          whatsappAutoCheck: false,
          allowUrlReputation: false,
          allowExternalAi: false,
        });
        input.value = stored.backendUrl || bg.DEFAULT_API_URL;
        if (autoCheckBox) autoCheckBox.checked = Boolean(stored.gmailAutoCheck);
        if (waAutoCheckBox) waAutoCheckBox.checked = Boolean(stored.whatsappAutoCheck);
        if (urlRepBox) urlRepBox.checked = Boolean(stored.allowUrlReputation);
        if (extAiBox) extAiBox.checked = Boolean(stored.allowExternalAi);
      } else {
        input.value = bg.DEFAULT_API_URL;
        if (autoCheckBox) autoCheckBox.checked = true;
        if (waAutoCheckBox) waAutoCheckBox.checked = false;
        if (urlRepBox) urlRepBox.checked = false;
        if (extAiBox) extAiBox.checked = false;
      }
      await updateAllowButtonVisibility();
    }

    if (autoCheckBox) {
      autoCheckBox.addEventListener("change", async () => {
        if (chromeApi && chromeApi.storage && chromeApi.storage.sync) {
          await chromeApi.storage.sync.set({ gmailAutoCheck: Boolean(autoCheckBox.checked) });
        }
        statusEl.textContent = autoCheckBox.checked
          ? "Auto-check emails I open is now ON."
          : "Auto-check emails I open is now OFF.";
      });
    }

    if (waAutoCheckBox) {
      waAutoCheckBox.addEventListener("change", async () => {
        if (chromeApi && chromeApi.storage && chromeApi.storage.sync) {
          await chromeApi.storage.sync.set({ whatsappAutoCheck: Boolean(waAutoCheckBox.checked) });
        }
        statusEl.textContent = waAutoCheckBox.checked
          ? "WhatsApp Web auto-check new incoming messages is now ON."
          : "WhatsApp Web auto-check new incoming messages is now OFF.";
      });
    }

    if (urlRepBox) {
      urlRepBox.addEventListener("change", async () => {
        if (chromeApi && chromeApi.storage && chromeApi.storage.sync) {
          await chromeApi.storage.sync.set({ allowUrlReputation: Boolean(urlRepBox.checked) });
        }
        statusEl.textContent = urlRepBox.checked
          ? "External URLhaus lookup is now ON."
          : "External URLhaus lookup is now OFF (local checks only).";
      });
    }

    if (extAiBox) {
      extAiBox.addEventListener("change", async () => {
        if (chromeApi && chromeApi.storage && chromeApi.storage.sync) {
          await chromeApi.storage.sync.set({ allowExternalAi: Boolean(extAiBox.checked) });
        }
        statusEl.textContent = extAiBox.checked
          ? "External Gemini explanation is now ON."
          : "External Gemini explanation is now OFF (local checks only).";
      });
    }

    if (saveBtn) saveBtn.addEventListener("click", handleSave);
    if (testBtn) testBtn.addEventListener("click", () => runTestConnection());
    if (allowBtn) allowBtn.addEventListener("click", handleAllowAccess);
    if (resetBtn) resetBtn.addEventListener("click", handleReset);
    if (input) input.addEventListener("input", updateAllowButtonVisibility);

    const readyPromise = loadInitial();
    return {
      readyPromise,
      handleSave,
      runTestConnection,
      handleAllowAccess,
      updateAllowButtonVisibility,
    };
  }

  if (typeof document !== "undefined" && document.getElementById("backend-url")) {
    document.addEventListener("DOMContentLoaded", () => {
      initOptionsController();
    });
  }

  return { initOptionsController };
});
