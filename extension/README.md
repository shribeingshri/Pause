# PAUSE Chrome Extension (Manifest V3)

## 1. What the Extension Does
PAUSE lets you check suspicious emails in **Gmail Web**, suspicious messages in **WhatsApp Web**, or selected text on any webpage. Results appear **inline** right where you are—either inside the in-page Shadow DOM card or directly inside the extension popup—without opening a separate results window.

## 2. Installation Instructions
Before loading the extension, start your PAUSE FastAPI backend locally (`uvicorn app.main:app --host 0.0.0.0 --port 8000`) or have your deployed HTTPS server URL ready.

## 3. How to Load It in Chrome
1. Open `chrome://extensions`
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the `extension` folder.
5. Open the PAUSE extension.
6. Configure the backend URL (or click **Allow access** / **Save**).
7. Click **Test connection**.

## 4. How to Configure the Backend & Permissions
- PAUSE uses Chrome's `optional_host_permissions` (`http://localhost/*`, `http://127.0.0.1/*`, `https://*/*`) and requests permission only for the single server origin you configure (`protocol + "//" + hostname + "/*"`).
- In the **popup**: if access to your PAUSE server has not been granted yet, a working **Allow access** button appears. Clicking it opens Chrome's permission prompt directly (and falls back to Settings if needed), then automatically retries your check.
- In **Settings** (`options.html`): enter your server URL (default `http://localhost:8000`) and click **Save**. Saving validates the URL (rejecting invalid URLs or embedded credentials), requests browser permission for that origin in the same click, and automatically runs **Test connection**.
- On **Gmail** or **WhatsApp Web**, if server permission is missing, the in-page card shows a **Fix access** button that opens Settings.

## 5. How to Test the Connection
- In **Settings**, click **Test connection** (or check the live status badge in the popup).
- PAUSE calls `GET /healthz` and reports distinct causes:
  - `Connected.` / `Connected`
  - `Needs permission.` / `Permission required.`
  - `Pause server is not running at <url>. Start it or change the address in Options.`
  - `Invalid API address.`

## 6. How Gmail Integration Works (Buyhatke-Style Automatic Overlay)
- Works on **Gmail Web** (`https://mail.google.com/*`) only. Does not support the Gmail mobile app.
- When you open Gmail, PAUSE initializes automatically and watches single-page email navigation via `MutationObserver`.
- When you open an individual email (with **Auto-check: ON**, which is enabled by default and toggleable ON/OFF right inside Gmail or Settings), PAUSE automatically extracts:
  - Sender display name and email address
  - Subject
  - Complete visible message body (ignoring quoted thread replies and attachments)
  - Hyperlink destinations (`a[href]` URLs inside the open email)
- PAUSE deduplicates by hashed `messageKey` (so DOM updates do not repeat API calls) and injects a compact contextual verdict badge/card in the bottom-right corner inside Shadow DOM—without requiring copying, pasting, or clicking a button.
- Opening another email automatically analyses the new email and updates the verdict.
- Click **Details** on the Gmail card for full tactics, exact quotes, **Show more**, and the **I already paid or shared something** checklist.
- When **Auto-check: OFF** is selected, PAUSE does not automatically read or send emails or scan your inbox; you can still click **Check this email with PAUSE** manually.

## 7. How WhatsApp Web Integration Works
- Works on **WhatsApp Web** (`https://web.whatsapp.com/*`) only. Does not support the native WhatsApp mobile app (use the Android Share-to-PAUSE app in `android/` for WhatsApp on Android phones).
- PAUSE never monitors WhatsApp automatically by default and never scans your chat list or conversation history.
- Right-clicking selected text and picking **Check with PAUSE** injects the inline Shadow DOM card near your selection (or falls back to the popup/badge on protected pages like `chrome://` or PDFs).

## 8. How PAUSE Mode & Opt-In Auto-Check Work
- On WhatsApp Web, PAUSE shows two controls at the bottom-right, both starting **OFF** by default:
  1. **PAUSE mode: OFF / ON** — While **ON**, clicking a single message bubble checks only that clicked message.
  2. **Auto incoming: OFF / ON** — Opt-in protection for newly arriving incoming messages in the currently open chat only. When **OFF**, nothing is observed or read. When **ON**, only newly arriving incoming bubbles (`.message-in`) in the open chat are checked (never `#pane-side` chat lists, outgoing messages, contact names, or phone numbers).

## 9. Exact Data Sent to the Backend
- **Gmail**:
  - Subject and visible email body in `text` (separated by a blank line)
  - Optional sender email address in `sender`
  - `channel`: `"gmail"`
- **WhatsApp Web**:
  - Only the clicked or selected message text in `text`
  - `channel`: `"whatsapp"`
  - No `sender`, contact name, phone number, chat name, or group name is ever sent.
- **General**: Maximum 4,000 characters, control characters stripped, extra whitespace normalized.

## 10. What the Extension Does NOT Do
- Does not open a separate `result.html` window or tab—all verdicts appear inline.
- Does not scan your Gmail inbox or unopened emails.
- Does not send Gmail attachments, images, CC/BCC lists, full headers, or cookies.
- Does not automatically monitor WhatsApp conversations.
- Does not send WhatsApp contact names, phone numbers, chat/group names, or history.
- Does not support Gmail mobile or WhatsApp mobile apps.
- Does not inject remote JavaScript or collect analytics.

## 11. Privacy Details
- Raw message text is never saved in `chrome.storage.local`, `chrome.storage.sync`, IndexedDB, or logs.
- Only the latest verdict object (without raw message text) is kept temporarily in `chrome.storage.session` until the browser session ends.
- Site permissions are limited strictly to `https://mail.google.com/*` and `https://web.whatsapp.com/*`, plus runtime optional permission for the single backend origin you choose.

## 12. Known Limitations
- **DOM changes**: Gmail and WhatsApp Web update their HTML classes and attributes periodically; layered selectors reduce breakage, but updates to those sites may require selector maintenance in `extractors.js`.
- **Verification scope**: Automated extension checks were verified against `jsdom` HTML fixtures and mocked `chrome.*` / `fetch` APIs; live Chrome testing on real `mail.google.com` and `web.whatsapp.com` accounts should be performed manually after loading unpacked.

## 13. Testing Commands
From the `extension/` folder:
```bash
npm install
npm test
```
Syntax check all extension JS files from repo root:
```bash
find extension -name "*.js" -not -path "*/node_modules/*" -print0 | while IFS= read -r -d '' file; do
  node --check "$file" || exit 1
done
```

## 14. Troubleshooting
- **"Pause server is not running at http://localhost:8000..."** — Start the FastAPI backend (`uvicorn app.main:app --host 0.0.0.0 --port 8000`) or change the address in Settings.
- **"Needs permission" / "Fix access"** — Click **Allow access** in the popup or **Save** in Settings to grant Chrome host permission for your backend origin.
- **"I couldn't read this message. Select the text and right-click, then choose Check with PAUSE."** — Highlight the suspicious text directly with your mouse and use the right-click **Check with PAUSE** menu.
