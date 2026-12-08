<div align="center">

# ‖ PAUSE

### AI-Powered Scam Detection for the Moments That Matter

**"Scammers don't beat your phone. They beat your calm."**

*Spot it. Stop it. Before it costs anything.*

`FastAPI` · `scikit-learn` · `Chrome Manifest V3` · `Kotlin + Jetpack Compose` · `URLhaus Threat Intelligence` · `Optional Gemini`

</div>

---

## Table of Contents

1. [The Problem](#1-the-problem)
2. [Meet PAUSE](#2-meet-pause)
3. [One Engine, Five Surfaces](#3-one-engine-five-surfaces)
4. [Walkthrough 1 — Web Checker & Emergency Rescue Flow](#4-walkthrough-1--web-checker--emergency-rescue-flow)
5. [Walkthrough 2 — WhatsApp Integration Simulator (`/whatsapp-demo`)](#5-walkthrough-2--whatsapp-integration-simulator-whatsapp-demo)
6. [Walkthrough 3 — Chrome Extension for Gmail & WhatsApp Web](#6-walkthrough-3--chrome-extension-for-gmail--whatsapp-web)
7. [Walkthrough 4 — Android Companion App (`Share to PAUSE`)](#7-walkthrough-4--android-companion-app-share-to-pause)
8. [Inside the Hybrid Risk Engine](#8-inside-the-hybrid-risk-engine)
9. [URLhaus Threat Intelligence](#9-urlhaus-threat-intelligence)
10. [Data Engineering & Model Evaluation](#10-data-engineering--model-evaluation)
11. [Quick Start & Phone Wi-Fi Testing](#11-quick-start--phone-wi-fi-testing)
12. [API Reference](#12-api-reference)
13. [Project Structure](#13-project-structure)
14. [Testing & Verification](#14-testing--verification)
15. [Privacy & Security by Design](#15-privacy--security-by-design)
16. [Honest Limitations](#16-honest-limitations)
17. [Roadmap & Deployment](#17-roadmap--deployment)

---

## 1. The Problem

Modern scams in India no longer look like broken-English spam. They are **psychological operations** that pair an **approach** (WhatsApp, SMS, email, a phone call, a fake courier link) with a **hook** engineered to break your calm in minutes:

| Scam Pattern | Psychological Hook |
|---|---|
| **Digital arrest / fake police or CBI** | *"Stay on this video call. Don't tell anyone. Transfer to the RBI verification account."* |
| **Bank KYC / OTP / UPI PIN theft** | *"Your account will be frozen tonight. Click this link and share your OTP to reactivate."* |
| **Fake courier & customs fees** | *"Pay a ₹25 re-delivery fee within 12 hours or your parcel will be returned."* |
| **Job & task deposit scams** | *"Earn ₹4,500 daily liking videos. Pay a ₹999 registration fee to start."* |
| **Fake scholarships & grants** | *"You've won a ₹45,000 scholarship. Pay the ₹1,499 processing fee before 6 PM."* |
| **Remote-access takeovers** | *"Install AnyDesk / QuickSupport so we can fix your account."* |
| **Family emergency impersonation** | *"Papa, my phone broke. I'm in hospital. Send ₹18,000 urgently to this UPI ID."* |

The people hit hardest are elders, first-time smartphone users, students, and job seekers. They are pressured to act **before they can pause and verify**.

---

## 2. Meet PAUSE

PAUSE gives users back the one thing scammers try to steal: **a moment to think.**

Paste a message, open an email in Gmail, click a WhatsApp Web bubble, or share a message on Android, and PAUSE will:

- 🛑 **Deliver a clear verdict:** `SCAM DETECTED` · `BE CAREFUL` · `NO STRONG SCAM SIGNALS FOUND` · `NOT SURE`
- 🔍 **Highlight exact evidence phrases** quoted directly from the message—never invented
- 🧠 **Name the manipulation tactic** in plain English (urgency, fear, secrecy, authority impersonation, upfront fee)
- 🌐 **Check extracted links** against abuse.ch **URLhaus** malware intelligence
- ✅ **Give concrete safe actions** and things to avoid doing
- 🚑 **Provide an immediate Rescue Flow** if someone already paid or shared details: India helpline **1930**, **cybercrime.gov.in**, **Sanchar Saathi Chakshu**, and a **100% browser-only** complaint summary generator

> [!IMPORTANT]
> PAUSE is built to be **honest about uncertainty**. When signals disagree, it returns **NOT SURE** instead of guessing. Unknown URLs are **never** labeled "safe."

---

## 3. One Engine, Five Surfaces

One shared FastAPI backend powers every surface. Every verdict, on every platform, comes from the **same** hybrid risk engine.

```mermaid
flowchart LR
    W["Web App<br/>Manual checker + Rescue flow"]
    S["WhatsApp Simulator<br/>/whatsapp-demo"]
    G["Chrome Extension<br/>Gmail auto-check"]
    WA["Chrome Extension<br/>WhatsApp Web click-to-check"]
    A["Android App<br/>Share to PAUSE"]

    W --> API
    S --> API
    G --> API
    WA --> API
    A --> API

    API["FastAPI<br/>POST /api/analyze"] --> E

    subgraph E["Hybrid Risk Engine"]
        R["Layer A<br/>14-tactic Rules Engine"]
        M["Layer B<br/>Trained ML Classifiers"]
        U["Threat Intel<br/>URLhaus"]
        L["Layer C<br/>Optional Gemini"]
    end

    E --> V["Verdict + Evidence + Safe Action"]
```

| # | Surface | What It Does | Entry Point |
|---|---|---|---|
| 1 | **Web App** | Manual message checker, 8 curated examples, exact phrase highlighting, and emergency Rescue Flow. | [`/`](static/index.html) |
| 2 | **WhatsApp Simulator** | Interactive WhatsApp-style prototype with 10 multi-message scenarios and hands-free **Live Demo** mode. | [`/whatsapp-demo`](static/whatsapp_demo.html) |
| 3 | **Gmail Auto-Check** | Buyhatke-style contextual overlay inside Gmail Web—analyses opened emails automatically. | [`extension/gmail.js`](extension/gmail.js) |
| 4 | **WhatsApp Web Shield** | Click-to-check `PAUSE mode` plus optional opt-in incoming message checking inside WhatsApp Web. | [`extension/whatsapp.js`](extension/whatsapp.js) |
| 5 | **Android Companion App** | Native Kotlin + Jetpack Compose app—long-press any WhatsApp message and tap **Share → PAUSE**. | [`android/`](android/) |

---

## 4. Walkthrough 1 — Web Checker & Emergency Rescue Flow

### Step 1: Landing Page & Gmail Extension Showcase

Visiting `http://localhost:8000/` introduces PAUSE's core promise alongside a live interactive preview of how **PAUSE for Gmail** protects an inbox, plus one-click links to the **WhatsApp Simulator** (`/whatsapp-demo`) and **Chrome Extension Installer** (`/install`).

![PAUSE Homepage and Gmail Extension Showcase](docs/screenshots/01_home_hero_gmail_showcase.png)

### Step 2: Checking a Suspicious Message

Scroll to **Check before you reply, click, or pay**, paste any SMS/WhatsApp/email/call transcript—or click one of the 8 built-in example chips (such as **Bank KYC scam**)—and click **Check this now**:

1. PAUSE sends `POST /api/analyze` to the FastAPI backend.
2. The verdict banner displays **`LIKELY SCAM`**, the detected category (*Bank KYC / OTP / Account Block Scam*), and the scam stage (*approach* / *hook* / *both*).
3. **Exact phrase highlighting** marks the suspicious spans inside the original text via safe DOM text nodes (`textContent`).
4. Each triggered **manipulation tactic** explains *why* it is risky (*OTP, PIN, or Credential Request*, *Fear, Arrest Threat, or Account Freeze*, *Artificial Urgency*, *Suspicious Action Link*).
5. Any extracted URLs show their **URLhaus Threat Intelligence** status, followed by **Recommended safe action** and **What to avoid doing**.

![PAUSE Web Checker Likely Scam Verdict](docs/screenshots/02_web_checker_scam_verdict.png)

### Step 3: "I already paid or shared something" Rescue Flow

If a user has already fallen for a scam, clicking **I already paid or shared something** jumps directly to the Rescue section:

- Immediate India emergency contacts: **1930** (National Cyber Crime Helpline), **cybercrime.gov.in**, and **Sanchar Saathi Chakshu**.
- **6 situation-specific checklists**: *Money transferred*, *OTP or PIN shared*, *Bank or card details shared*, *Aadhaar or documents shared*, *Remote-access app installed*, and *Suspicious link opened*.
- **100% Browser-Only Complaint Summary Generator**: Generates a clean incident summary for 1930 or the user's bank **without sending a single character to PAUSE's server**.

![PAUSE Emergency Rescue Flow and Browser-Only Complaint Generator](docs/screenshots/03_rescue_flow.png)

---

## 5. Walkthrough 2 — WhatsApp Integration Simulator (`/whatsapp-demo`)

> **PAUSE WhatsApp Simulator — Interactive prototype**
>
> This prototype demonstrates how PAUSE could analyse incoming WhatsApp messages and provide contextual scam warnings. Real WhatsApp integration is a proposed future implementation.

Designed for hackathon evaluators and product demos, `/whatsapp-demo` lets anyone experience real-time scam detection inside a responsive, WhatsApp-inspired messenger—powered live by PAUSE's real `/api/analyze` pipeline.

### Desktop Experience: Inline Security Alerts & URLhaus Checks

![PAUSE WhatsApp Simulator Desktop View](docs/screenshots/04_whatsapp_simulator_scam.png)

### Mobile Experience: Responsive View & Zero False Alarms on Legit Alerts

![PAUSE WhatsApp Simulator Mobile View Showing Looks OK](docs/screenshots/05_whatsapp_simulator_legit_mobile.png)

### How to Walk Through the Simulator

1. **Browse or search 10 preloaded multi-message scenarios** using the sidebar search bar or **All (10) / Suspicious (7) / Legitimate (3)** filter pills:
   - **Suspicious (7):** *1. Fake scholarship payment scam*, *2. Bank KYC suspension scam*, *3. UPI PIN theft*, *4. Fake parcel delivery message*, *5. OTP harvesting*, *6. Job offer registration-fee scam*, *7. Hinglish bank fraud conversation*.
   - **Legitimate (3):** *8. Legitimate family conversation*, *9. Legitimate bank notification*, *10. Legitimate OTP safety warning* (verifying PAUSE never cries wolf on genuine bank safety reminders).
2. **Trigger Live Demo:** Click **Start Live Demo** to stream a curated sequence of scam, Hinglish, URLhaus, and legitimate messages across chats automatically—complete with **Pause**, **Resume**, and **Stop** controls.
3. **Simulate Custom Messages:** Type any message into the bottom composer and click:
   - **Send** to send it as your outgoing reply (with `✓✓` read ticks).
   - **Simulate Incoming** to deliver it as an incoming message, triggering live `/api/analyze` (`channel: "whatsapp"`) with a loading spinner and an inline PAUSE security card directly beneath the bubble.
4. **Click `+ Incoming Message`** to advance the current scenario's scripted follow-up messages, or **Reset Chat** to clear the thread and re-run live analysis.

### Real vs. Simulated

| ✅ Real (Production PAUSE Engine) | 🎭 Simulated (Prototype UI) |
|---|---|
| Every verdict via `POST /api/analyze` (`channel: "whatsapp"`) | Messenger layout, contact avatars, and chat list |
| 14-tactic Rules Engine + 4 trained ML models | 10 preloaded conversation threads |
| Live URLhaus malware-URL lookups & optional Gemini | `+ Incoming Message` & `Start Live Demo` timer |
| Highlighted evidence phrases, tactics, and safe actions | Message timestamps and `✓✓` read ticks |

**Integrity & Safety Guarantees:**
- **Zero fake verdicts:** If the backend is offline or times out, PAUSE displays **Analysis Unavailable** with a **Retry analysis** button—never a guessed verdict.
- **No uncalibrated percentages:** Numeric confidence is only shown if calibrated; because PAUSE's TF-IDF + LogisticRegression scores are uncalibrated, no misleading `%` is displayed.
- **XSS-proof:** All untrusted message text is rendered strictly via `textContent`.

---

## 6. Walkthrough 3 — Chrome Extension for Gmail & WhatsApp Web

PAUSE's **Chrome Manifest V3 extension (v1.2.0)** brings the same protection directly into **Gmail Web** and **WhatsApp Web**, using isolated **Shadow DOM** cards so page styles never break and untrusted content stays sandboxed.

### Installing the Extension (`/install`)

Visit `http://localhost:8000/install` for a 7-step visual installation guide and one-click ZIP download (`pause-chrome-extension.zip`), or load `extension/` directly as an unpacked extension:

![PAUSE Chrome Extension 7-Step Install Guide](docs/screenshots/06_install_extension.png)

1. Start the PAUSE backend (`uvicorn app.main:app --host 0.0.0.0 --port 8000`) or use your deployed URL.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select [`extension/`](extension/) (or unzip `pause-chrome-extension.zip` downloaded from `/install`).
4. Click the PAUSE toolbar icon and click **Allow access** to grant host permission strictly for your configured backend origin (no broad `<all_urls>`).

### How It Works in Gmail Web (`extension/gmail.js`)

Inspired by Buyhatke's contextual shopping overlay:
1. Open Gmail (`https://mail.google.com/`). PAUSE initializes automatically with a `MutationObserver` watching Gmail's single-page navigation.
2. Open any individual email. PAUSE extracts **only that email's** sender name, sender email, subject, visible body, and actual `<a href>` link destinations (never your inbox list, never attachments).
3. Repeat visits to the same email are **deduplicated** to avoid redundant API calls.
4. A compact verdict card appears right inside Gmail. Clicking **Details** expands manipulation tactics, URLhaus results, and safe actions; toggling **Auto-check: ON/OFF** pauses automatic checking anytime.

### How It Works in WhatsApp Web (`extension/whatsapp.js`)

- **Privacy-first default:** **PAUSE mode starts OFF.** Nothing in your WhatsApp Web inbox is read automatically.
- Turn **PAUSE mode: ON** in the floating badge and click any single message bubble to inspect only that message's text (excluding contact names, timestamps, and chat history).
- An optional **Auto incoming** toggle lets users opt in to checking newly arriving `.message-in` bubbles.
- **Any webpage:** Select text anywhere, right-click → **Check with PAUSE** to see an inline Shadow DOM verdict card on the spot.

See [`extension/README.md`](extension/README.md) for architecture details and troubleshooting.

---

## 7. Walkthrough 4 — Android Companion App (`Share to PAUSE`)

For mobile WhatsApp users, [`android/`](android/) provides a native **Kotlin + Jetpack Compose** companion app:

1. Long-press any suspicious message inside WhatsApp on Android.
2. Tap **Share → PAUSE**.
3. Android dispatches a standard `ACTION_SEND` (`text/plain`) intent to PAUSE, which sends `{"text": "...", "channel": "whatsapp"}` to your PAUSE backend.
4. View the full verdict (`LIKELY SCAM`, `BE CAREFUL`, `LOOKS OK`, `NOT SURE`), highlighted phrases, manipulation tactics, extracted links, and safe actions.

> [!NOTE]
> WhatsApp does not provide a public API to read personal chats on Android. PAUSE respects that boundary: it relies strictly on explicit user-initiated `ACTION_SEND` sharing and never reads private databases or bypasses encryption.

See [`android/README.md`](android/README.md) for Gradle build and APK installation instructions.

---

## 8. Inside the Hybrid Risk Engine

PAUSE never relies on a single black-box probability. It fuses **4 complementary layers** in [`app/analyzer.py`](app/analyzer.py):

### Layer A — 14-Tactic Manipulation Rules Engine ([`app/rules.py`](app/rules.py))

| Severity | Tactics Detected |
|---|---|
| **High** | `credential_request` · `fear_threat_arrest` · `authority_impersonation` · `secrecy_isolation` · `stay_on_line` · `install_remote_app` · `unusual_payment` · `emotional_family_emergency` |
| **Medium** | `urgency_deadline` · `upfront_fee` · `too_good_reward` · `link_or_download` · `identity_channel_mismatch` |
| **Low** | `channel_switch` |

- **OTP Request vs. OTP Safety Warning:** Distinguishes *"Share your OTP immediately"* from legitimate bank reminders like *"NEVER share this OTP with anyone"*.
- **Hinglish Coverage:** Detects Romanized Hindi scam hooks (*"Apna OTP abhi share karo"*, *"kisi ko mat batana"*, *"call mat kaatna"*, *"turant verification fee bhejo"*).

### Layer B — Trained Scikit-Learn ML Models ([`app/ml.py`](app/ml.py))

Four modality-specific pipelines using `FeatureUnion` of word `(1, 2)` and character `char_wb (3, 5)` TF-IDF + class-balanced `LogisticRegression`:

| Model Artifact | Role |
|---|---|
| `sms_classifier.joblib` | Binary scam vs. legit classification for SMS, WhatsApp, and email |
| `sms_category_classifier.joblib` | 4-class scam category prediction |
| `conversation_classifier.joblib` | Multi-turn scam dialogue classification |
| `call_classifier.joblib` | Hinglish phone-call transcript classification (blended with `sms_classifier` for English calls) |

### Threat Intelligence — URLhaus ([`app/services/urlhaus_service.py`](app/services/urlhaus_service.py))

Extracts links safely without visiting them and checks them against URLhaus.

### Layer C — Optional Gemini Explanation ([`app/llm.py`](app/llm.py))

When `GEMINI_API_KEY` is configured, generates plain-language explanations while treating user text as untrusted data and stripping any LLM quote that is not an **exact substring** of the input. Without `GEMINI_API_KEY`, PAUSE runs **100% offline** on Rules + ML.

### Verdict Fusion Rules

- Any **critical tactic** (`credential_request`, `install_remote_app`, `fear_threat_arrest`, `unusual_payment`) prevents `looks_ok`.
- Any **URLhaus `match_found`** elevates the verdict to `likely_scam` (`high` confidence) and prepends `malware_url_urlhaus`.
- A URLhaus `not_found` **never** downgrades Rules/ML warnings.
- When Rules and ML disagree, PAUSE returns `not_sure` or `be_careful` rather than guessing.

---

## 9. URLhaus Threat Intelligence

PAUSE integrates the official **abuse.ch URLhaus API** via [`app/url_extractor.py`](app/url_extractor.py) and [`app/services/urlhaus_service.py`](app/services/urlhaus_service.py).

| Setting / Detail | Value / Behavior |
|---|---|
| **Endpoint** | `POST https://urlhaus-api.abuse.ch/v1/url/` |
| **Authentication** | `Auth-Key` header read strictly from backend `.env` (`URLHAUS_AUTH_KEY`) |
| **Safe URL Extraction** | Extracts plain-text HTTP/HTTPS/www links and HTML `<a href>` destinations; handles punctuation, shorteners (`bit.ly`, `tinyurl.com`, etc.), duplicates, malformed URLs, and IDN punycode—**never visits links** |
| **Caching & Timeouts** | Thread-safe in-memory TTL cache (`URLHAUS_CACHE_TTL_SECONDS=900`), `URLHAUS_TIMEOUT_SECONDS=5.0`, `URLHAUS_MAX_URLS=5` |

| URLhaus Response | PAUSE Behavior |
|---|---|
| `query_status == "ok"` | Elevates to `LIKELY SCAM`, flags **Known malware-distribution URL detected**, lists threat type, status, tags, blacklists, and payloads |
| `query_status == "no_results"` | Reports **"URL not found in URLhaus database."** — **never** claims the URL is safe |
| Timeout / HTTP error / missing key | Gracefully falls back to Rules + ML without crashing or leaking secrets |

> [!CAUTION]
> `URLHAUS_AUTH_KEY` lives **only** in your gitignored `.env` file. It is never sent to the frontend, Chrome extension, Android app, logs, error messages, or API responses.

---

## 10. Data Engineering & Model Evaluation

All 7 workspace datasets were inspected with [`scripts/inspect_datasets.py`](scripts/inspect_datasets.py) (see [`docs/DATA_NOTES.md`](docs/DATA_NOTES.md)):

| Raw Folder | Format | Raw Rows | Unique Texts | How Used |
|---|---|---:|---:|---|
| `scam-dataset/` | CSV | 14,000 | 14,000 | `sms_classifier` + 4-class `sms_category_classifier` |
| `india-spam-sms/` | Parquet | 20,010 | 19,230 | `sms_classifier` (Indian SMS spam/ham) |
| `ScamShield-IN/` | JSONL | 8,066 | 578 labeled | Filtered valid `legit`/`fraud` rows |
| `sms+spam+collection/` | TSV | 5,574 | 5,171 | `sms_classifier` (UCI baseline) |
| `scammer-conversation/` | CSV | 1,000 | 758 | `conversation_classifier` |
| `scam-dialogue/` | CSV | 1,600 | 1,598 | `conversation_classifier` |
| `hinglish-call-dataset/` | CSV | 10,000 | 743 | `call_classifier` (deduplicated Hinglish calls) |

- **Leak-free splits:** Text is normalized and deduplicated before a deterministic (`random_state=42`) 70% / 15% / 15% stratified split (`train.csv`: 15,123; `val.csv`: 3,240; `eval_set.csv`: 3,243).
- **Zero untrusted `.pkl` execution:** Raw `.pkl` files inside dataset folders are never loaded, and raw datasets are excluded from Git.

### Live Model Evaluation Dashboard (`/eval`)

![PAUSE Model Evaluation Page](docs/screenshots/07_model_evaluation.png)

| Dataset | Engine | Decided / Total | Not Sure | Precision | Scam Recall | F1 | Legit FPR |
|---|---|---:|---:|---:|---:|---:|---:|
| `handwritten_cases.csv` | `rules_only` | 42 / 42 | 0 | 1.0000 | 1.0000 | 1.0000 | 0.0000 |
| `handwritten_cases.csv` | `ml_only` | 42 / 42 | 0 | 0.9545 | 0.9130 | 0.9333 | 0.0526 |
| `handwritten_cases.csv` | **`hybrid`** | **41 / 42** | **1** | **1.0000** | **1.0000** | **1.0000** | **0.0000** |
| `eval_set.csv` | `rules_only` | 3,243 / 3,243 | 0 | 0.9851 | 0.5574 | 0.7120 | 0.0049 |
| `eval_set.csv` | `ml_only` | 3,243 / 3,243 | 0 | 0.9949 | 0.9899 | 0.9924 | 0.0029 |
| `eval_set.csv` | **`hybrid`** | **3,181 / 3,243** | **62** | **0.9911** | **0.9902** | **0.9907** | **0.0049** |

Full confusion matrices and error analysis are in [`docs/EVAL.md`](docs/EVAL.md).

---

## 11. Quick Start & Phone Wi-Fi Testing

```bash
# 1. Install dependencies (Python 3.12)
pip install -r requirements.txt

# 2. Configure optional API keys (URLhaus, Gemini)
cp .env.example .env

# 3. (Optional) Re-run data preparation, training, and evaluation
#    Pre-generated splits and trained .joblib artifacts already ship in data/ and artifacts/.
python3 scripts/inspect_datasets.py
python3 scripts/prepare_data.py
python3 scripts/train_model.py
python3 scripts/evaluate.py

# 4. Launch PAUSE
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

| URL | Surface |
|---|---|
| `http://localhost:8000/` | Web Checker, Gmail Showcase & Rescue Flow |
| `http://localhost:8000/whatsapp-demo` | Interactive WhatsApp Simulator |
| `http://localhost:8000/install` | Chrome Extension 7-Step Install Guide & ZIP |
| `http://localhost:8000/eval` | Live Model & Hybrid Engine Evaluation |
| `http://localhost:8000/privacy` | Privacy & Security Commitments |
| `http://localhost:8000/docs` | FastAPI Interactive Swagger Docs |

### Testing on a Phone Over the Same Wi-Fi

Because `uvicorn` binds to `0.0.0.0:8000` and `/whatsapp-demo` uses relative same-origin API/static paths:

```bash
ipconfig getifaddr en0   # macOS: prints your local Wi-Fi IP, e.g. 192.168.1.42
```

Open `http://<YOUR_MAC_IP>:8000/whatsapp-demo` in Safari or Chrome on your phone (ensure macOS Firewall allows incoming connections on port `8000`).

### Environment Variables (`.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `URLHAUS_AUTH_KEY` | *(empty)* | Enables URLhaus malware-URL checks |
| `URLHAUS_TIMEOUT_SECONDS` | `5.0` | HTTP timeout for URLhaus requests |
| `URLHAUS_CACHE_TTL_SECONDS` | `900` | In-memory cache TTL (seconds) |
| `URLHAUS_MAX_URLS` | `5` | Max extracted URLs checked per message |
| `GEMINI_API_KEY` | *(empty)* | Enables optional Gemini plain-language summary |
| `LLM_MODEL` | `gemini-2.0-flash` | Gemini model identifier |
| `ALLOWED_ORIGINS` | `*` | CORS allow-list |
| `RATE_LIMIT_PER_MINUTE` | `60` | Per-IP sliding-window limit on `POST /api/*` |

---

## 12. API Reference

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/analyze` | Analyze `{ "text", "channel", "sender" }`. Returns `verdict`, `confidence`, `headline`, `summary`, `scam_type`, `stage`, `tactics`, `evidence_phrases`, `safe_action`, `do_not`, `check_with_someone_message`, `whatsapp_share_url`, `analysis_mode`, `ml_signal`, and `url_intelligence`. |
| `GET` | `/healthz` | Service health, loaded models, `llm_configured`, `urlhaus_configured`, and `version`. |
| `GET` | `/healthz/live` | Liveness probe (process running). |
| `GET` | `/healthz/ready` | Readiness probe (verifies ML models initialized; returns `503` if not ready). |
| `GET` | `/api/examples` | Returns 8 curated scam and legitimate examples. |
| `POST` | `/api/whatsapp-link` | Builds a safe `https://wa.me/?text=...` link. |
| `GET` | `/api/eval` | Returns `eval_report.json` and `model_metadata.json`. |

```bash
curl -X POST http://localhost:8000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"text": "Your KYC has expired. Click http://hdfc-kyc-update.xyz and share your OTP.", "channel": "whatsapp"}'
```

---

## 13. Project Structure

```text
pause-ml/
├── app/                            # FastAPI backend + Hybrid Risk Engine
│   ├── main.py                     #   Routes, static serving, /whatsapp-demo
│   ├── analyzer.py                 #   Rules + ML + URLhaus + LLM fusion
│   ├── rules.py                    #   14-tactic manipulation rules engine
│   ├── ml.py                       #   ModelRegistry and modality routing
│   ├── llm.py                      #   Optional Gemini explanation layer
│   ├── url_extractor.py            #   Safe plain-text & HTML <a href> URL extractor
│   ├── services/urlhaus_service.py #   URLhaus API client + TTL cache
│   ├── security.py                 #   Rate limiter + CSP/security headers
│   └── schemas.py                  #   Pydantic v2 request/response schemas
├── static/                         # Web App + WhatsApp Simulator
│   ├── index.html / app.js         #   Web checker, Gmail showcase & Rescue flow
│   ├── whatsapp_demo.*             #   Interactive /whatsapp-demo simulator
│   ├── install.html / install.js   #   7-step extension install page
│   ├── eval.html / privacy.html    #   Evaluation & privacy pages
│   └── downloads/                  #   Packaged pause-chrome-extension.zip
├── extension/                      # Chrome Manifest V3 Extension (v1.2.0)
│   ├── gmail.js / whatsapp.js      #   Gmail auto-check + WhatsApp Web click-to-check
│   ├── extractors.js / render.js   #   DOM extractors + Shadow DOM UI cards
│   ├── background.js / popup.*     #   Service worker + permission-safe popup/options
│   └── tests/                      #   32 Node + jsdom automated UI/unit tests
├── android/                        # Kotlin + Jetpack Compose Share-to-PAUSE app
├── scripts/                        # inspect_datasets, prepare_data, train_model, evaluate, check_repo_clean
├── artifacts/                      # Trained .joblib models + eval_report.json
├── data/                           # Deduplicated splits + 42 handwritten cases
├── docs/                           # DATA_NOTES.md, EVAL.md, screenshots/
├── tests/                          # 33 pytest backend & integration tests
├── Dockerfile · DEPLOY.md · requirements.txt
```

---

## 14. Testing & Verification

```bash
pytest -v                                   # 43 passed (backend, ML, URLhaus, security, Playwright browser smoke, 10 simulator scenarios)
cd extension && npm install && npm test     # 32 passed (extension + WhatsApp simulator UI)
python3 evaluation/scripts/run_evaluation.py # Reproducible benchmark & calibration report
bash scripts/check_repo_clean.sh            # Verifies zero raw datasets, .env secrets, or .pkl files tracked
```

All automated tests run **100% offline** with mocked external HTTP calls (URLhaus and Gemini) so CI and local runs never leak secrets or send live external requests.

---

## 15. Privacy & Security by Design

- 🔒 **Zero message logging:** Text is analysed in memory and discarded immediately.
- 🏠 **Offline-capable core:** Without `GEMINI_API_KEY`, message text never leaves your PAUSE server. With URLhaus enabled, only **extracted URLs** are checked against URLhaus.
- 🧾 **Browser-only Rescue form:** The 1930 complaint summary generator runs 100% locally in the browser.
- 🛡️ **Hardened HTTP headers:** Strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.
- 🧼 **XSS-proof DOM rendering:** Untrusted text is inserted exclusively via `textContent`; extension overlays live inside isolated Shadow DOM roots.
- 🔑 **Server-side secrets:** `.env` is gitignored; keys never appear in client code or API responses.
- 🚦 **Per-IP rate limiting:** Sliding-window protection on all `POST /api/*` endpoints.

---

## 16. Honest Limitations

- ML scores are **uncalibrated** and should not be read as probabilities (which is why UI cards show categorical verdicts instead of percentages).
- Novel slang or non-English regional scripts beyond English and Hinglish may have lower coverage.
- Synthetic conversation/call datasets yield high held-out metrics that do not automatically guarantee identical accuracy on noisy real-world calls.
- URLhaus specializes in **malware-distribution** URLs, not every credential-phishing domain.
- `/whatsapp-demo` is an **interactive prototype simulator**, not connected to real WhatsApp accounts.
- The Chrome extension supports **desktop Gmail Web and WhatsApp Web** only (not mobile apps); live browser testing on real accounts must be run manually after loading unpacked.

---

## 17. Roadmap & Deployment

```mermaid
flowchart LR
    A["User forwards a<br/>suspicious message"] --> B["WhatsApp Business<br/>Cloud API webhook"]
    B --> C["PAUSE backend"]
    C --> D["Hybrid Risk Engine"]
    D --> E["Verdict + safe action<br/>sent back in chat"]
```

- **WhatsApp Business Cloud API bot:** Turn the `/whatsapp-demo` experience into a real forward-to-check helpline.
- **Regional Indian languages:** Devanagari Hindi, Tamil, Telugu, Bengali, Marathi.
- **Chrome Web Store** publishing & **calibrated probability outputs**.

PAUSE ships with a production [`Dockerfile`](Dockerfile). See [`DEPLOY.md`](DEPLOY.md) for **Render**, **Google Cloud Run**, and Chrome Extension production deployment steps.

---

<div align="center">

**‖ PAUSE.** Because one calm moment can save a lifetime of savings.

*Built for the Fraud Shield — Fighting AI-Powered Scams challenge.*

</div>
