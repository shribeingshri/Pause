"use strict";

const DEFAULT_API_URL = "http://localhost:8000";

async function getBackendUrl() {
  const data = await chrome.storage.sync.get({ backendUrl: DEFAULT_API_URL });
  return (data.backendUrl || DEFAULT_API_URL).replace(/\/+$/, "");
}

document.addEventListener("DOMContentLoaded", async () => {
  const statusEl = document.getElementById("conn-status");
  const webLink = document.getElementById("open-webapp-link");
  const optionsLink = document.getElementById("open-options-link");
  const analyzeBtn = document.getElementById("analyze-btn");
  const errorBox = document.getElementById("popup-error");

  const backendUrl = await getBackendUrl();
  webLink.href = backendUrl;

  optionsLink.addEventListener("click", (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  chrome.runtime.sendMessage({ type: "TEST_CONNECTION", backendUrl }, (resp) => {
    if (chrome.runtime.lastError || !resp) {
      statusEl.textContent = "Offline";
      statusEl.classList.add("status-fail");
      return;
    }
    if (resp.status === "connected") {
      statusEl.textContent = "Connected";
      statusEl.classList.add("status-ok");
    } else if (resp.status === "permission_required") {
      statusEl.textContent = "Allow in Settings";
      statusEl.classList.add("status-fail");
    } else {
      statusEl.textContent = "Offline";
      statusEl.classList.add("status-fail");
    }
  });

  analyzeBtn.addEventListener("click", () => {
    const text = document.getElementById("popup-text").value.trim();
    const channel = document.getElementById("popup-channel").value;
    if (!text) {
      errorBox.textContent = "Please paste a message first.";
      errorBox.classList.remove("hidden");
      return;
    }
    errorBox.classList.add("hidden");
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = "Checking...";

    chrome.runtime.sendMessage({ type: "ANALYZE", text, channel }, (resp) => {
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = "Check with PAUSE";

      if (chrome.runtime.lastError || !resp || !resp.ok) {
        errorBox.textContent =
          (resp && resp.error) || "Could not reach PAUSE. Check the address in settings.";
        errorBox.classList.remove("hidden");
        return;
      }

      chrome.windows.create({
        url: chrome.runtime.getURL("result.html"),
        type: "popup",
        width: 500,
        height: 660,
      });
    });
  });
});
