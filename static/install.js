"use strict";

/**
 * Distribution configuration for PAUSE Chrome Extension.
 * Switching to Chrome Web Store later only requires setting:
 *   mode: "chrome_web_store", chromeWebStoreUrl: "https://chromewebstore.google.com/detail/..."
 */
const EXTENSION_DISTRIBUTION = {
  mode: "developer_zip",
  version: "1.2.0",
  zipUrl: "/static/downloads/pause-chrome-extension.zip",
  chromeWebStoreUrl: null,
};

document.addEventListener("DOMContentLoaded", () => {
  const primaryBtn = document.getElementById("primary-download-btn");
  const step1Link = document.getElementById("step1-download-link");
  const badge = document.getElementById("dist-badge");
  const note = document.getElementById("dist-note");

  if (EXTENSION_DISTRIBUTION.mode === "chrome_web_store" && EXTENSION_DISTRIBUTION.chromeWebStoreUrl) {
    if (primaryBtn) {
      primaryBtn.href = EXTENSION_DISTRIBUTION.chromeWebStoreUrl;
      primaryBtn.removeAttribute("download");
      primaryBtn.textContent = "Add to Chrome";
      primaryBtn.target = "_blank";
      primaryBtn.rel = "noopener noreferrer";
    }
    if (step1Link) {
      step1Link.href = EXTENSION_DISTRIBUTION.chromeWebStoreUrl;
      step1Link.removeAttribute("download");
      step1Link.textContent = "Open Chrome Web Store";
    }
    if (badge) badge.textContent = `Chrome Web Store · v${EXTENSION_DISTRIBUTION.version}`;
    if (note) note.textContent = "Official one-click Chrome Web Store installation.";
  } else {
    if (primaryBtn) primaryBtn.href = EXTENSION_DISTRIBUTION.zipUrl;
    if (step1Link) step1Link.href = EXTENSION_DISTRIBUTION.zipUrl;
  }

  const copyBtn = document.getElementById("copy-ext-url-btn");
  const copyStatus = document.getElementById("copy-ext-status");
  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText("chrome://extensions/");
        if (copyStatus) {
          copyStatus.textContent = "Copied!";
          setTimeout(() => { copyStatus.textContent = ""; }, 2500);
        }
      } catch {
        if (copyStatus) copyStatus.textContent = "Copy manually: chrome://extensions/";
      }
    });
  }
});
