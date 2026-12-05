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
4. [Inside the Hybrid Risk Engine](#4-inside-the-hybrid-risk-engine)
5. [URLhaus Threat Intelligence](#5-urlhaus-threat-intelligence)
6. [The WhatsApp Integration Simulator](#6-the-whatsapp-integration-simulator)
7. [PAUSE for Gmail and WhatsApp Web (Chrome Extension)](#7-pause-for-gmail-and-whatsapp-web-chrome-extension)
8. [Android Companion App: Share to PAUSE](#8-android-companion-app-share-to-pause)
9. [Data and Model Performance](#9-data-and-model-performance)
10. [Quick Start](#10-quick-start)
11. [API Reference](#11-api-reference)
12. [Project Structure](#12-project-structure)
13. [Testing and Quality](#13-testing-and-quality)
14. [Privacy and Security by Design](#14-privacy-and-security-by-design)
15. [Honest Limitations](#15-honest-limitations)
16. [Roadmap](#16-roadmap)
17. [Deployment](#17-deployment)

---

## 1. The Problem

Modern scams in India no longer look like broken-English spam. They are **psychological operations** that pair an **approach** (WhatsApp, SMS, email, a phone call, a fake courier link) with a **hook** built to break your judgement in minutes:

| Scam pattern | The hook |
|---|---|
| **Digital arrest / fake police or CBI** | "Stay on this video call. Don't tell anyone. Pay into the RBI verification account." |
| **Bank KYC / OTP / UPI PIN theft** | "Your account will be frozen tonight. Share your OTP to reactivate." |
| **Fake courier and customs fees** | "Pay a ₹25 re-delivery fee within 12 hours or your parcel goes back." |
| **Job and task deposit scams** | "Earn ₹4,500 daily liking videos. Pay a ₹999 registration fee to start." |
| **Fake scholarships and prizes** | "You've won a ₹45,000 grant. Pay the processing fee before 6 PM." |
| **Remote-access takeovers** | "Install AnyDesk so we can fix your account." |
| **Family emergency impersonation** | "Papa, my phone broke. I'm in hospital. Send money to this UPI ID." |

The people hit hardest are elders, first-time smartphone users, students, and job seekers. They are pushed to act **before they can think**.

---

## 2. Meet PAUSE

PAUSE gives people back the one thing scammers try to take away: **a moment to think.**

Paste a message, open an email, or share a WhatsApp chat, and PAUSE will:

- 🛑 **Give a clear verdict.** `LIKELY SCAM` · `BE CAREFUL` · `LOOKS OK` · `NOT SURE`
- 🔍 **Point to the exact words** that triggered the warning, quoted straight from the message.
- 🧠 **Name the manipulation tactic** in plain language: urgency, fear, secrecy, a fake authority, an upfront fee.
- 🌐 **Check links** against the abuse.ch **URLhaus** malware database.
- ✅ **Tell you what to do next**, step by step.
- 🚑 **Help you recover** if you already paid or shared something: helpline **1930**, **cybercrime.gov.in**, **Sanchar Saathi Chakshu**, and a complaint summary that is generated **only in your browser**.

> [!IMPORTANT]
> PAUSE is built to be **honest about uncertainty**. When the signals disagree, it says **NOT SURE** instead of guessing. It never calls an unknown link "safe."

---

## 3. One Engine, Five Surfaces

One shared FastAPI backend powers every surface. Every verdict, on every platform, comes from the **same** risk engine.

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

| # | Surface | What it does | Where |
|---|---|---|---|
| 1 | **Web App** | Paste any message, see highlighted evidence, get safe actions, and use the "I already paid or shared something" rescue flow. | [`static/`](static/) |
| 2 | **WhatsApp Simulator** | A fully interactive WhatsApp-style prototype with 10 realistic scenarios and a hands-free **Live Demo**. Every verdict is real. | [`/whatsapp-demo`](static/whatsapp_demo.html) |
| 3 | **Gmail Auto-Check** | Open an email in Gmail and a PAUSE verdict card appears inside the page. No copy, no paste, no click. | [`extension/gmail.js`](extension/gmail.js) |
| 4 | **WhatsApp Web Click-to-Check** | Turn on PAUSE mode, click any message, and see the verdict right under it. | [`extension/whatsapp.js`](extension/whatsapp.js) |
| 5 | **Android Share to PAUSE** | Long-press a WhatsApp message, tap **Share → PAUSE**, and get the verdict. | [`android/`](android/) |

---

## 4. Inside the Hybrid Risk Engine

PAUSE does not rely on a single black-box score. It combines **explainable rules**, **trained models**, and **live threat intelligence**, then fuses them with conservative logic designed to keep false alarms low.

### Layer A: Manipulation Rules Engine ([`app/rules.py`](app/rules.py))

Detects **14 manipulation tactics** and returns the **exact phrase** that matched:

| High severity | Medium severity | Low severity |
|---|---|---|
| `credential_request` · `fear_threat_arrest` · `authority_impersonation` · `secrecy_isolation` · `stay_on_line` · `install_remote_app` · `unusual_payment` · `emotional_family_emergency` | `urgency_deadline` · `upfront_fee` · `too_good_reward` · `link_or_download` · `identity_channel_mismatch` | `channel_switch` |

**Smart distinction:** PAUSE knows the difference between a scammer saying *"Share your OTP"* and a bank saying *"NEVER share this OTP with anyone."* Real bank alerts and safety reminders are recognised as legitimate. **Hinglish** hooks such as *"Apna OTP abhi share karo"* and *"kisi ko mat batana"* are caught too.

### Layer B: Trained ML Classifiers ([`app/ml.py`](app/ml.py))

Four scikit-learn pipelines, each tuned for a different kind of text:

| Model | Built for |
|---|---|
| `sms_classifier` | Single SMS / WhatsApp messages (scam vs. legit) |
| `sms_category_classifier` | Scam type (4 classes) |
| `conversation_classifier` | Multi-turn chat transcripts |
| `call_classifier` | Hinglish phone-call transcripts |

Each uses word (1–2) + character (3–5) **TF-IDF** features with class-balanced **Logistic Regression**. PAUSE routes each message to the right model automatically.

### Threat Intelligence: URLhaus ([`app/services/urlhaus_service.py`](app/services/urlhaus_service.py))

Every link in the message is extracted and checked against the URLhaus database of known malware-distribution URLs. [Details below.](#5-urlhaus-threat-intelligence)

### Layer C: Optional Gemini Explanation ([`app/llm.py`](app/llm.py))

When `GEMINI_API_KEY` is set, Gemini rewrites the summary in friendlier language. User text is treated as **untrusted data**, and any "quote" from the model that is not an **exact substring** of the original message is removed. Without a key, PAUSE runs **fully offline** on its own rules and models.

### Verdict Fusion ([`app/analyzer.py`](app/analyzer.py))

- A **critical tactic** (OTP request, arrest threat, remote-access app, unusual payment) means the verdict can **never** be `LOOKS OK`.
- A **URLhaus match** raises the verdict to `LIKELY SCAM` with **high** confidence.
- A link **not found** in URLhaus **never** lowers a warning.
- If rules and ML **disagree**, PAUSE says `NOT SURE` or `BE CAREFUL` rather than overstating its certainty.

---

## 5. URLhaus Threat Intelligence

PAUSE integrates the official **abuse.ch URLhaus API** as an external threat-intelligence layer.

| | |
|---|---|
| **Endpoint** | `POST https://urlhaus-api.abuse.ch/v1/url/` |
| **Auth** | `Auth-Key` header, read from the backend `.env` only |
| **Fields used** | `query_status`, `url_status`, `threat`, `tags`, `date_added`, `blacklists`, `payloads` |
| **Caching** | Thread-safe in-memory TTL cache (`URLHAUS_CACHE_TTL_SECONDS`, default `900`) |
| **Timeout** | `URLHAUS_TIMEOUT_SECONDS`, default `5.0` |
| **Max links per message** | `URLHAUS_MAX_URLS`, default `5` |

**A dedicated URL extractor** ([`app/url_extractor.py`](app/url_extractor.py)) finds links in plain text **and** real `<a href>` destinations in HTML email. It handles trailing punctuation, shorteners (`bit.ly`, `tinyurl.com`, and more), duplicates, malformed URLs, and international domain names. **It never visits a link.**

**How results are reported:**

| URLhaus says | PAUSE says |
|---|---|
| `ok` (match) | 🔴 **Known malware-distribution URL detected.** Verdict raised to `LIKELY SCAM`. |
| `no_results` | ⚪ **URL not found in URLhaus database.** Never "safe." Unknown links can still be phishing. |
| Error / timeout / no key | ⚪ **Lookup unavailable.** Rules and ML still decide. |

> [!CAUTION]
> The Auth-Key lives **only** in the gitignored backend `.env`. It is never sent to the web app, the Chrome extension, logs, error messages, or API responses, and it is never committed to Git.

**Setup:**

1. Get a free Community Auth-Key at https://auth.abuse.ch/
2. `cp .env.example .env`
3. Set `URLHAUS_AUTH_KEY=your_key_here`
4. Confirm with `GET /healthz` → `"urlhaus_configured": true`

---

## 6. The WhatsApp Integration Simulator

> **PAUSE WhatsApp Simulator — Interactive prototype**
>
> This prototype demonstrates how PAUSE could analyse incoming WhatsApp messages and provide contextual scam warnings. Real WhatsApp integration is a proposed future implementation.

Open **`/whatsapp-demo`** and see what scam protection inside a messenger could feel like.

### The experience

- 💬 A familiar **chat list** with avatars, timestamps, search, and **All / Suspicious / Legitimate** filters
- 🟢 Incoming and outgoing **message bubbles** with read ticks (`✓✓`) and smooth entry animations
- ✍️ **Send your own messages**, or deliver any text as a **simulated incoming message**
- ➕ **+ Incoming Message** delivers the next scripted message in the current chat
- ▶️ **Start Live Demo** plays a curated sequence across chats automatically, with **Pause**, **Resume**, and **Stop**
- 🛡️ A **PAUSE security alert** appears directly under each incoming message
- 📱 Fully **responsive**: on phones it switches between the chat list and the conversation, just like a real messenger

### The 10 built-in scenarios

| Suspicious | Legitimate |
|---|---|
| 1. Fake scholarship payment | 8. Family conversation |
| 2. Bank KYC suspension | 9. Real bank transaction alert |
| 3. UPI PIN theft | 10. Real "never share your OTP" warning |
| 4. Fake parcel delivery fee | |
| 5. OTP harvesting | |
| 6. Job offer registration fee | |
| 7. Hinglish bank fraud | |

Each scenario is a realistic multi-message conversation.

### What each inline alert shows

- Verdict (`LIKELY SCAM` / `BE CAREFUL` / `LOOKS OK` / `NOT SURE`) and risk level
- Suspicious phrases, highlighted inside the original bubble
- Manipulation tactics, each with a short explanation
- URLhaus results for every link
- Recommended safe action
- Analysis engine used (for example `rules+ml+urlhaus`)

### Real vs. simulated

| ✅ Real | 🎭 Simulated |
|---|---|
| Every verdict, from `POST /api/analyze` with `channel: "whatsapp"` | The chat interface, contacts, and conversations |
| Rules engine, ML models, URLhaus lookups, optional Gemini | The incoming-message timer and the Live Demo script |
| Phrase highlighting, tactics, and safe actions | Read ticks and timestamps |

**Integrity guarantees:**

- No fake detection engine and no random verdicts. If the backend is offline or times out, the alert says **Analysis Unavailable** and offers **Retry**. It never invents a result.
- A numeric confidence is shown **only** if the backend provides a calibrated value. PAUSE's ML scores are uncalibrated, so no percentage is shown.
- All message text is rendered with `textContent`, so HTML or script in a message can never run.
- Not affiliated with WhatsApp. The simulator is never connected to anyone's real WhatsApp account.

---

## 7. PAUSE for Gmail and WhatsApp Web (Chrome Extension)

A **Chrome Manifest V3** extension (v1.2.0) brings PAUSE into the places people actually read messages.

### 📧 Gmail: protection that works on its own

Inspired by contextual shopping assistants like Buyhatke, but built for safety:

1. Open Gmail. PAUSE starts automatically.
2. Open an email. PAUSE detects it.
3. It extracts the **sender**, **sender email**, **subject**, **body**, and **real link destinations**.
4. A clean verdict card appears **inside Gmail**, in an isolated **Shadow DOM**.
5. Open another email and the card updates. Repeat visits are **deduplicated**, so no repeated API calls.

Built with a `MutationObserver` for Gmail's single-page navigation, a dedicated extraction module, and a background service worker for backend calls. **Auto-check** has a visible ON/OFF switch.

### 💬 WhatsApp Web: you stay in control

- **PAUSE mode starts OFF.** Turn it ON and click a message to check it.
- Only the **clicked message text** is sent. No contact names, phone numbers, or chat history.
- An optional, **opt-in** mode can check new incoming messages.

### 🔐 Permissions done right

- A real **Allow access** button requests host permission **only** for your PAUSE server's origin.
- Falls back to the Settings page if the permission popup closes.
- Right-click **Check with PAUSE** works on selected text on any page.

**Install:**

1. Start the backend (see [Quick Start](#10-quick-start)) or use your deployed URL.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose [`extension/`](extension/). You can also download the packaged ZIP from the web app's `/install` page.
4. Click the PAUSE icon, then **Allow access**.
5. Open Gmail or WhatsApp Web.

See [`extension/README.md`](extension/README.md) for full details.

---

## 8. Android Companion App: Share to PAUSE

A native **Kotlin + Jetpack Compose** app in [`android/`](android/).

1. Long-press a suspicious WhatsApp message.
2. Tap **Share → PAUSE**.
3. See the verdict, suspicious phrases, tactics, links, and safe actions.

It uses Android's standard `ACTION_SEND` share intent and calls the same `/api/analyze` endpoint.

> [!NOTE]
> WhatsApp offers no public API for reading personal chats. PAUSE respects that boundary: it uses explicit, user-initiated sharing and never reads private databases or touches end-to-end encryption.

See [`android/README.md`](android/README.md) for build instructions.

---

## 9. Data and Model Performance

### Seven datasets, carefully cleaned

All datasets were inspected with [`scripts/inspect_datasets.py`](scripts/inspect_datasets.py). Full notes are in [`docs/DATA_NOTES.md`](docs/DATA_NOTES.md).

| Dataset | Format | Raw rows | Unique texts | Used for |
|---|---|---:|---:|---|
| `scam-dataset/` | CSV | 14,000 | 14,000 | SMS scam detection + 4-class category |
| `india-spam-sms/` | Parquet | 20,010 | 19,230 | Indian SMS spam vs. ham |
| `ScamShield-IN/` | JSONL | 8,066 | 578 labeled | Filtered fraud vs. legit SMS |
| `sms+spam+collection/` | TSV | 5,574 | 5,171 | UCI SMS baseline |
| `scammer-conversation/` | CSV | 1,000 | 758 | Multi-turn conversations |
| `scam-dialogue/` | CSV | 1,600 | 1,598 | Multi-turn scam dialogues |
| `hinglish-call-dataset/` | CSV | 10,000 | 743 | Hinglish call transcripts |

**Engineering decisions that matter:**

- **Deduplicated before splitting**, so no text appears in both training and test data. The Hinglish set alone shrank from 10,000 rows to 743 unique texts.
- **Deterministic 70 / 15 / 15 stratified split** (`random_state=42`): 15,123 train, 3,240 validation, 3,243 test.
- **Untrusted `.pkl` files in raw datasets are never loaded.** Raw data stays out of Git, which is verified by [`scripts/check_repo_clean.sh`](scripts/check_repo_clean.sh).

### Held-out model results

| Model | Test rows | Accuracy | Precision | Scam recall | F1 | Legit false-positive rate |
|---|---:|---:|---:|---:|---:|---:|
| `sms_classifier` | 2,777 | **0.9935** | 0.9934 | 0.9870 | **0.9902** | **0.32%** |
| `conversation_classifier` | 354 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0.00% |
| `call_classifier` | 112 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0.00% |
| `sms_category_classifier` | 733 | 0.9795 | — | — | 0.9797 (macro) | — |

> [!NOTE]
> The conversation and call corpora are synthetic or templated, which is why they score perfectly. That is exactly why PAUSE pairs ML with an explainable rules engine and tests itself on **42 handwritten, realistic cases**.

### The hybrid engine beats either layer alone

| Dataset | Engine | Decided / total | Not sure | Precision | Scam recall | F1 | Legit FPR |
|---|---|---:|---:|---:|---:|---:|---:|
| Handwritten cases | Rules only | 42 / 42 | 0 | 1.0000 | 1.0000 | 1.0000 | 0.00% |
| Handwritten cases | ML only | 42 / 42 | 0 | 0.9545 | 0.9130 | 0.9333 | 5.26% |
| Handwritten cases | **Hybrid** | **41 / 42** | **1** | **1.0000** | **1.0000** | **1.0000** | **0.00%** |
| Test set | Rules only | 3,243 / 3,243 | 0 | 0.9851 | 0.5574 | 0.7120 | 0.49% |
| Test set | ML only | 3,243 / 3,243 | 0 | 0.9949 | 0.9899 | 0.9924 | 0.29% |
| Test set | **Hybrid** | **3,181 / 3,243** | **62** | **0.9911** | **0.9902** | **0.9907** | **0.49%** |

On realistic handwritten messages, the hybrid engine caught **every scam with zero false alarms**, and it marked the one case it could not settle as `NOT SURE` instead of guessing. Full confusion matrices and error analysis are in [`docs/EVAL.md`](docs/EVAL.md) and on the live `/eval` page.

---

## 10. Quick Start

```bash
# 1. Install dependencies (Python 3.12)
pip install -r requirements.txt

# 2. Configure optional keys (URLhaus, Gemini)
cp .env.example .env

# 3. (Optional) Rebuild the data pipeline and models.
#    Pre-built artifacts already ship in data/ and artifacts/.
python3 scripts/inspect_datasets.py
python3 scripts/prepare_data.py
python3 scripts/train_model.py
python3 scripts/evaluate.py

# 4. Launch PAUSE
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

| Open | To see |
|---|---|
| http://localhost:8000/ | Web checker and rescue flow |
| http://localhost:8000/whatsapp-demo | WhatsApp Integration Simulator |
| http://localhost:8000/install | Chrome extension install guide |
| http://localhost:8000/eval | Model evaluation dashboard |
| http://localhost:8000/docs | Interactive API docs |

### 📱 Try it on your phone

Because the server binds to `0.0.0.0`, any phone on the **same Wi-Fi** can open PAUSE:

```bash
ipconfig getifaddr en0          # macOS: prints your local IP, e.g. 192.168.1.42
```

Then open `http://<your-ip>:8000/whatsapp-demo` on your phone. If it does not load, allow incoming connections on port `8000` in your firewall.

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `URLHAUS_AUTH_KEY` | *(empty)* | Turns on URLhaus link checks |
| `URLHAUS_TIMEOUT_SECONDS` | `5.0` | URLhaus request timeout |
| `URLHAUS_CACHE_TTL_SECONDS` | `900` | How long URLhaus results are cached |
| `URLHAUS_MAX_URLS` | `5` | Most links checked per message |
| `GEMINI_API_KEY` | *(empty)* | Turns on optional Gemini explanations |
| `LLM_MODEL` | `gemini-2.0-flash` | Gemini model name |
| `ALLOWED_ORIGINS` | `*` | CORS allow-list |
| `RATE_LIMIT_PER_MINUTE` | `60` | Per-IP limit on API POST requests |

---

## 11. API Reference

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/analyze` | Analyse `{ "text", "channel", "sender" }`. Returns the verdict, confidence, headline, summary, scam type, stage, tactics, evidence phrases, safe action, things to avoid, a share message, the analysis mode, the ML signal, and `url_intelligence`. |
| `GET` | `/healthz` | Service status, loaded models, and whether Gemini and URLhaus are configured |
| `GET` | `/api/examples` | 8 curated scam and legitimate examples |
| `POST` | `/api/whatsapp-link` | Builds a safe `https://wa.me/?text=...` link |
| `GET` | `/api/eval` | Evaluation metrics and model metadata |
| `GET` | `/`, `/whatsapp-demo`, `/install`, `/eval`, `/privacy` | Web pages |

**Channels:** `whatsapp`, `sms`, `email`, `gmail`, `phone_call`, `website`, `social_media`, `other`

**Example:**

```bash
curl -X POST http://localhost:8000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"text": "Your KYC has expired. Click http://hdfc-kyc-update.xyz and share your OTP.", "channel": "whatsapp"}'
```

---

## 12. Project Structure

```text
pause-ml/
├── app/                        # FastAPI backend + hybrid risk engine
│   ├── main.py                 #   Routes, security middleware, page serving
│   ├── analyzer.py             #   Verdict fusion (rules + ML + URLhaus + LLM)
│   ├── rules.py                #   14-tactic manipulation rules engine
│   ├── ml.py                   #   Model registry and routing
│   ├── llm.py                  #   Optional Gemini explanation layer
│   ├── url_extractor.py        #   Safe URL extraction (text + HTML hrefs)
│   ├── services/urlhaus_service.py   # URLhaus client with TTL cache
│   ├── security.py             #   Rate limiting + security headers
│   └── schemas.py              #   Pydantic request/response models
├── static/                     # Web app
│   ├── index.html / app.js     #   Checker + rescue flow
│   ├── whatsapp_demo.*         #   WhatsApp Integration Simulator
│   ├── install.html            #   Chrome extension install guide
│   └── downloads/              #   Packaged extension ZIP
├── extension/                  # Chrome MV3 extension (Gmail + WhatsApp Web)
├── android/                    # Kotlin + Jetpack Compose Share-to-PAUSE app
├── scripts/                    # Data inspection, preparation, training, evaluation
├── artifacts/                  # Trained model files + metrics
├── data/                       # Processed splits + 42 handwritten test cases
├── docs/                       # DATA_NOTES.md, EVAL.md
├── tests/                      # pytest suite
├── Dockerfile, DEPLOY.md
└── requirements.txt
```

---

## 13. Testing and Quality

```bash
pytest -v                                   # Backend: 33 tests
cd extension && npm install && npm test     # Extension + simulator UI: 32 tests
bash scripts/check_repo_clean.sh            # No datasets, secrets, or .pkl files in Git
```

| Suite | Tests | Covers |
|---|---:|---|
| **Backend (`pytest`)** | **33** | Rules, ML loading and routing, verdict fusion, API validation, rate limiting, URLhaus parsing, caching, timeouts and secret safety, all 10 simulator scenarios against the real engine |
| **Extension + Simulator (`node --test` + `jsdom`)** | **32** | Gmail extraction and auto-check, WhatsApp Web modes, the permission flow, XSS-safe rendering, simulator scenarios, custom messages, URLhaus states, offline and timeout handling, mobile view, Live Demo start / pause / stop |

All tests run **fully offline**. External calls to URLhaus and Gemini are mocked, so test runs never send real traffic.

---

## 14. Privacy and Security by Design

- 🔒 **No message logging.** Text is analysed in memory and discarded. It is never written to logs or a database.
- 🏠 **Offline by default.** Without a Gemini key, message text never leaves your PAUSE server. With URLhaus on, only the **extracted links** are sent to URLhaus, never the message.
- 🧾 **Rescue form stays in the browser.** The complaint summary generator never contacts the server.
- 🛡️ **Hardened headers.** Strict Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, `no-referrer`, and a locked-down Permissions-Policy.
- 🚦 **Per-IP rate limiting** on every API POST request.
- 🧼 **XSS-safe rendering everywhere.** Untrusted text is shown with `textContent`. Extension UI lives in an isolated Shadow DOM.
- 🔑 **Secrets stay server-side.** `.env` is gitignored, and keys never reach browsers, extensions, or responses.
- 🙋 **User in control.** WhatsApp Web checking is OFF by default, Gmail auto-check can be turned off, and extension host permissions are requested only for your own server.

---

## 15. Honest Limitations

- ML scores are **uncalibrated** and should not be read as probabilities. That is why the UI shows verdicts, not percentages.
- New slang and regional scripts beyond English and Hinglish may be missed.
- Synthetic conversation and call datasets produce excellent test scores that may not fully carry over to real calls.
- URLhaus focuses on **malware-distribution** links, not every phishing page. A link not listed there can still be dangerous.
- The **WhatsApp Simulator is a prototype**. It does not connect to real WhatsApp accounts.
- The extension supports **Gmail Web and WhatsApp Web on desktop Chrome**, not the Gmail or WhatsApp mobile apps.
- Live Chrome testing on real Gmail and WhatsApp accounts must be done by hand after loading the unpacked extension. Automated tests use realistic DOM fixtures.

---

## 16. Roadmap

```mermaid
flowchart LR
    A["User forwards a<br/>suspicious message"] --> B["WhatsApp Business<br/>Cloud API webhook"]
    B --> C["PAUSE backend"]
    C --> D["Hybrid Risk Engine"]
    D --> E["Verdict + safe action<br/>sent back in chat"]
```

- 🤝 **WhatsApp Business "forward-to-check" bot.** The simulator is the blueprint.
- 🌏 **More Indian languages**: Hindi in Devanagari, Tamil, Telugu, Bengali, Marathi.
- 🏪 **Chrome Web Store** publication.
- 📞 **Live call transcript protection** for digital-arrest scams.
- 📊 **Calibrated confidence scores**, so a meaningful percentage can be shown.
- 🔗 **More threat-intel feeds** for phishing domains.

---

## 17. Deployment

PAUSE ships with a production-ready [`Dockerfile`](Dockerfile). See [`DEPLOY.md`](DEPLOY.md) for **Render**, **Google Cloud Run**, and Chrome extension production setup.

---

<div align="center">

**‖ PAUSE.** Because one calm moment can save a lifetime of savings.

*Built for the Fraud Shield: Fighting AI-Powered Scams challenge.*

</div>
