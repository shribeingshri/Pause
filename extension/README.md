# PAUSE Chrome Extension (Manifest V3)

## 1. What the Extension Does
PAUSE lets you check suspicious emails in **Gmail Web** and suspicious messages in **WhatsApp Web** without leaving the page. Results appear inside a clean, isolated in-page card using the PAUSE FastAPI backend (ML models + manipulation rules).

## 2. Installation Instructions
Before loading the extension, start your PAUSE FastAPI backend locally (`uvicorn app.main:app --host 0.0.0.0 --port 8000`) or have your deployed HTTPS server URL ready.

## 3. How to Load It in Chrome
1. Open chrome://extensions
2. Enable Developer mode.
3. Click Load unpacked.
4. Select the extension folder.
5. Open the PAUSE extension.
6. Configure the backend URL.
7. Click Test connection.

## 4. How to Configure the Backend
- Open the PAUSE extension **Settings** (right-click the extension icon → **Options**, or click **Settings** in the popup).
- Enter your PAUSE server address (default: `http://localhost:8000`).
- Only `http://` or `https://` URLs without embedded username/password credentials are accepted.
- When you click **Save**, Chrome asks permission only for that exact server origin. The URL is saved only if permission is granted.

## 5. How to Test the Connection
- In **Settings**, click **Test connection**.
- PAUSE calls `GET /healthz` on your configured server and shows one of:
  - `Connected.`
  - `Could not connect.`
  - `Permission required.`
  - `Invalid API address.`

## 6. How Gmail Integration Works
- Works on **Gmail Web** (`https://mail.google.com/*`) only. Does not support the Gmail mobile app.
- PAUSE does **not** scan your Gmail inbox or message list.
- When you open an individual email, a **Check this email with PAUSE** button appears near the subject line (or at the bottom-right corner).
- If you highlight text before clicking the button, **selected text takes priority** and only your selection is checked.
- Otherwise, PAUSE extracts only the subject, sender email address, and visible body of the currently open email (ignoring attachments and older collapsed/quoted messages).
- Optional setting **Auto-check emails I open (Gmail only)** is **OFF by default** in Settings.

## 7. How WhatsApp Web Integration Works
- Works on **WhatsApp Web** (`https://web.whatsapp.com/*`) only. Does not support the native WhatsApp mobile app.
- PAUSE never monitors WhatsApp automatically and never scans your chat list or conversation history.
- You can also highlight any message on WhatsApp Web or any webpage, right-click, and choose **Check with PAUSE**.

## 8. How PAUSE Mode Works
- On WhatsApp Web, PAUSE shows a floating pill at the bottom-right: **PAUSE mode: OFF**.
- While **OFF**, clicking messages does nothing—no text is read or sent.
- Click the pill to switch it to **PAUSE mode: ON**.
- While **ON**, clicking a single message bubble sends only that bubble's visible text to PAUSE and shows a compact verdict card right beside/above it. Clicking outside message bubbles does nothing.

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
- **Verification scope**: All automated extension checks were verified against `jsdom` HTML fixtures and mocked API calls; live Chrome testing on real `mail.google.com` and `web.whatsapp.com` accounts should be performed manually after loading unpacked.

## 13. Testing Commands
From the `extension/` folder:
```bash
npm install
npm test
```
Syntax check all extension JS files from repo root:
```bash
find extension -maxdepth 2 -name "*.js" -print0 | while IFS= read -r -d '' file; do
  node --check "$file" || exit 1
done
```

## 14. Troubleshooting
- **"Could not reach PAUSE. Check the address in settings."** — Make sure the FastAPI server is running (`uvicorn app.main:app --host 0.0.0.0 --port 8000`), open Settings, click **Save**, accept the browser origin permission prompt, and click **Test connection**.
- **"I couldn't read this message. Select the text and right-click, then choose Check with PAUSE."** — Highlight the suspicious text directly with your mouse and use the right-click **Check with PAUSE** menu.
- **Permission required** — Chrome requires you to approve host access for your backend URL via **Save** or **Test connection** in Extension Settings.
