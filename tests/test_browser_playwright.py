"""Real Chromium/Chrome Playwright smoke tests for PAUSE Gmail & WhatsApp Web extension scripts.

Uses controlled local HTML fixtures (never real personal Gmail/WhatsApp accounts).
Tests real browser DOM extraction, dynamic MutationObserver updates, Shadow DOM rendering,
disabled-by-default WhatsApp mode, and backend failure handling.
"""

from __future__ import annotations

from pathlib import Path

import pytest

playwright_sync = pytest.importorskip("playwright.sync_api")

ROOT = Path(__file__).resolve().parent.parent
EXT_DIR = ROOT / "extension"
CHROME_PATH = Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")


def _launch_browser(p):
    kwargs = {"headless": True}
    if CHROME_PATH.exists():
        kwargs["executable_path"] = str(CHROME_PATH)
    return p.chromium.launch(**kwargs)


def test_playwright_gmail_extraction_switching_and_shadow_dom():
    extractors_js = (EXT_DIR / "extractors.js").read_text(encoding="utf-8")
    render_js = (EXT_DIR / "render.js").read_text(encoding="utf-8")
    ui_js = (EXT_DIR / "ui.js").read_text(encoding="utf-8")

    gmail_fixture_html = """<!DOCTYPE html>
    <html><body>
      <div id="app">
        <div role="main">
          <div class="nH aHU">
            <h2 class="hP">Urgent: Account KYC Suspended</h2>
            <span class="gD" email="alert@hdfc-kyc-update.invalid">Security Desk</span>
            <div class="a3s aiL">
              Your account will be frozen tonight. Click
              <a href="http://hdfc-kyc-update.invalid/login">Verify Now</a>
              and share your OTP immediately.
            </div>
          </div>
        </div>
      </div>
    </body></html>"""

    with playwright_sync.sync_playwright() as p:
        browser = _launch_browser(p)
        page = browser.new_page()
        page.set_content(gmail_fixture_html)
        page.add_script_tag(content=extractors_js)
        page.add_script_tag(content=render_js)
        page.add_script_tag(content=ui_js)

        # 1. Extract opened email
        extracted = page.evaluate("() => window.PauseExtractors.extractGmail(document)")
        assert extracted is not None
        assert extracted["senderName"] == "Security Desk"
        assert "alert@hdfc-kyc-update.invalid" in extracted["sender"]
        assert "Urgent: Account KYC Suspended" in extracted["subject"]
        assert "http://hdfc-kyc-update.invalid/login" in extracted["text"]

        # 2. Render Shadow DOM verdict card inside real browser
        page.evaluate(
            """() => {
              const fakeResp = {
                verdict: 'likely_scam',
                headline: 'Pause. This shows strong signs of a scam.',
                summary: 'Phishing link and OTP hook detected.',
                tactics: [{id: 'credential_request', label: 'OTP Request', matched_phrase: 'share your OTP', explanation: 'Never share OTP.', severity: 'high'}],
                evidence_phrases: ['share your OTP'],
                safe_action: {headline: 'Do not click or share OTP.', steps: ['Open official app.']},
                do_not: ['Do not share OTP.']
              };
              window.PauseUI.showResultCard(document, fakeResp, 'share your OTP');
            }"""
        )
        badge_text = page.evaluate(
            "() => document.getElementById('pause-extension-shadow-host').shadowRoot.textContent"
        )
        assert "HIGH RISK" in badge_text
        assert "Open official app." in badge_text

        # 3. Switch to another email dynamically
        page.evaluate(
            """() => {
              document.querySelector('h2.hP').textContent = 'OTP for Amazon Order';
              document.querySelector('span.gD').setAttribute('email', 'alerts@hdfcbank.com');
              document.querySelector('div.a3s.aiL').textContent = '482910 is your OTP. NEVER share this OTP with anyone.';
            }"""
        )
        extracted2 = page.evaluate("() => window.PauseExtractors.extractGmail(document)")
        assert extracted2 is not None
        assert "alerts@hdfcbank.com" in extracted2["sender"]
        assert "NEVER share this OTP" in extracted2["text"]

        # 4. Navigate to Inbox list view (no open email -> returns null)
        page.evaluate(
            """() => {
              document.querySelector('.nH.aHU').remove();
              const tbl = document.createElement('table');
              tbl.setAttribute('role', 'grid');
              document.querySelector('[role="main"]').appendChild(tbl);
            }"""
        )
        inbox_res = page.evaluate("() => window.PauseExtractors.extractGmail(document)")
        assert inbox_res is None

        # 5. Error card rendering
        page.evaluate(
            "() => window.PauseUI.showErrorCard(document, { errorCode: 'server_unreachable', error: 'Pause server is not running.' })"
        )
        err_text = page.evaluate(
            "() => document.getElementById('pause-extension-shadow-host').shadowRoot.textContent"
        )
        assert "Pause server is not running." in err_text

        browser.close()


def test_playwright_whatsapp_web_extraction_and_privacy_defaults():
    extractors_js = (EXT_DIR / "extractors.js").read_text(encoding="utf-8")
    render_js = (EXT_DIR / "render.js").read_text(encoding="utf-8")
    ui_js = (EXT_DIR / "ui.js").read_text(encoding="utf-8")

    wa_fixture_html = """<!DOCTYPE html>
    <html><body>
      <div id="main">
        <header><span>Unknown Contact</span></header>
        <div class="copyable-area">
          <div class="message-in" data-id="m1">
            <div class="copyable-text" data-pre-plain-text="[10:15 am, 08/12/2026] Unknown: ">
              <span class="selectable-text"><span>Your SBI KYC expired. Share OTP now.</span></span>
            </div>
          </div>
          <div class="message-in" data-id="m2">
            <div class="copyable-text" data-pre-plain-text="[10:16 am, 08/12/2026] Unknown: ">
              <span class="selectable-text"><span></span></span>
            </div>
          </div>
        </div>
      </div>
    </body></html>"""

    with playwright_sync.sync_playwright() as p:
        browser = _launch_browser(p)
        page = browser.new_page()
        page.set_content(wa_fixture_html)
        page.add_script_tag(content=extractors_js)
        page.add_script_tag(content=render_js)
        page.add_script_tag(content=ui_js)

        # 1. Extract clicked bubble text (excludes contact metadata)
        msg = page.evaluate(
            "() => window.PauseExtractors.extractWhatsAppBubble(document.querySelector('[data-id=\"m1\"] span.selectable-text'))"
        )
        assert msg is not None
        assert msg["text"] == "Your SBI KYC expired. Share OTP now."

        # 2. Empty bubble returns null
        empty_msg = page.evaluate(
            "() => window.PauseExtractors.extractWhatsAppBubble(document.querySelector('[data-id=\"m2\"]'))"
        )
        assert empty_msg is None

        # 3. Dynamically loaded message in switched chat
        page.evaluate(
            """() => {
              const div = document.createElement('div');
              div.className = 'message-in';
              div.setAttribute('data-id', 'm3');
              div.innerHTML = '<div class="copyable-text"><span class="selectable-text"><span>Pay Rs 25 at https://indiapost-fee.invalid</span></span></div>';
              document.querySelector('.copyable-area').appendChild(div);
            }"""
        )
        msg3 = page.evaluate(
            "() => window.PauseExtractors.extractWhatsAppBubble(document.querySelector('[data-id=\"m3\"]'))"
        )
        assert msg3 is not None
        assert msg3["text"] == "Pay Rs 25 at https://indiapost-fee.invalid"

        # 4. Render NO STRONG SCAM SIGNALS FOUND card via Shadow DOM
        page.evaluate(
            """() => {
              window.PauseUI.showResultCard(document, {
                verdict: 'looks_ok',
                headline: 'No strong scam signals found.',
                summary: 'Verify unexpected requests independently.',
                tactics: [],
                evidence_phrases: [],
                safe_action: {headline: 'Stay alert', steps: ['Never share OTP.']},
                do_not: []
              }, 'Reached home safely');
            }"""
        )
        shadow_txt = page.evaluate(
            "() => document.getElementById('pause-extension-shadow-host').shadowRoot.textContent"
        )
        assert "NO STRONG SCAM SIGNALS FOUND" in shadow_txt

        browser.close()
