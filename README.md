# PAUSE — AI-Powered Scam Detection

**"Scammers don't beat your phone. They beat your calm."**
**Spot it. Stop it. Before it costs anything.**

PAUSE is an AI-powered consumer scam shield built for the **Fraud Shield — Fighting AI-Powered Scams** challenge. It unifies **5 surfaces** backed by one shared **FastAPI + Scikit-Learn + Hybrid Risk Engine**:

1. **Web Application (`static/`)** — Manual checker, 8 realistic examples, model evaluation view, and emergency rescue flow.
2. **Interactive WhatsApp Simulator (`/whatsapp-demo`)** — Simulated WhatsApp prototype with 10 multi-message scenarios, live demo mode, and real-time inline `/api/analyze` alerts.
3. **Gmail Chrome Extension (`extension/gmail.js`)** — Buyhatke-style contextual overlay inside Gmail Web.
4. **WhatsApp Web Chrome Extension (`extension/whatsapp.js`)** — Click-to-check `PAUSE mode` plus opt-in incoming-message protection inside WhatsApp Web.
5. **Android Companion App (`android/`)** — Native **Share to PAUSE** (`ACTION_SEND`) app for checking forwarded/shared WhatsApp messages on Android phones.

---

## 1. Problem Statement & Why PAUSE Is Needed

Modern scams in India rarely look like broken-English spam anymore. Attackers combine an **APPROACH** (WhatsApp, SMS, phone calls, fake courier links, social ads) with a psychological **HOOK**:
- **Digital Arrest & Fake Police/CBI Calls** (stay on video call, secrecy, "RBI verification account")
- **Fake Bank KYC & OTP/UPI PIN Phishing**
- **Fake Courier / Customs Duty Traps**
- **Part-Time Task / Job Deposit Scams**
- **Remote-Access Takeovers** (AnyDesk / TeamViewer QuickSupport)
- **Family Emergency & Impersonation Hooks**

Victims—especially elders, first-time smartphone users, students, and job seekers—are pressured to act in minutes. **PAUSE** slows that moment down, highlights the exact manipulation phrases, explains *why* they are suspicious in plain English, and gives immediate safe actions plus a rescue flow if money or details were already shared.

---

## 2. Main Features

- **3-Layer Hybrid Risk Engine**:
  1. **Layer A — Manipulation Rules Engine (`app/rules.py`)**: Detects 14 manipulation tactics (`fear_threat_arrest`, `authority_impersonation`, `secrecy_isolation`, `stay_on_line`, `install_remote_app`, `unusual_payment`, `credential_request`, `urgency_deadline`, `upfront_fee`, `too_good_reward`, `link_or_download`, `channel_switch`, `emotional_family_emergency`, `identity_channel_mismatch`). Explicitly distinguishes **OTP requests** ("Share your OTP") from **legitimate OTP safety warnings** ("NEVER share this OTP with anyone").
  2. **Layer B — Trained ML Classifiers (`app/ml.py`)**: Word (1–2) + character (3–5) TF-IDF + class-balanced Logistic Regression models trained per modality (`sms_classifier`, `sms_category_classifier`, `conversation_classifier`, `call_classifier`).
  3. **Layer C — Optional Gemini Explanation (`app/llm.py`)**: When `GEMINI_API_KEY` is configured, generates plain-language summaries while treating user text as untrusted data and stripping any quote that is not an exact substring of the input. Works 100% offline/without an API key.
- **Unified Web App (`static/`)**:
  - Clean, accessible navy/white interface with 8 realistic example buttons.
  - Exact phrase highlighting without unsafe HTML injection.
  - **Ask someone you trust on WhatsApp** (`https://wa.me/?text=...`) button.
  - **"I already paid or shared something" Rescue Flow**: Actionable steps for 6 incident types, India helpline **1930**, `https://cybercrime.gov.in`, **Sanchar Saathi Chakshu**, and a **100% browser-only complaint summary generator** (never sent to the backend).
- **Chrome Manifest V3 Extension (`extension/`)**:
  - Right-click selected text on any webpage or **WhatsApp Web** → **Check with PAUSE**.
  - Popup manual checker with live `/healthz` status.
  - Configurable backend URL (`options.html`, default `http://localhost:8000`).

---

## 3. Screenshots

> *Placeholder: Add screenshots of the PAUSE Web App verdict view, Rescue Flow, and Chrome Extension right-click result window on WhatsApp Web here.*

---

## 4. Architecture Diagram

```text
+-----------------------------------+      +------------------------------------+
|        PAUSE Web App (/)          |      |  Chrome Extension (Manifest V3)    |
|  - Manual check & 8 examples      |      |  - Right-click "Check with PAUSE"  |
|  - Safe phrase highlighting       |      |  - Works on WhatsApp Web selection |
|  - Rescue flow (1930 / Chakshu)   |      |  - Popup check + configurable URL  |
+-----------------+-----------------+      +------------------+-----------------+
                  |                                           |
                  +--------------------+----------------------+
                                       |  POST /api/analyze
                                       v
+-------------------------------------------------------------------------------+
|                           FastAPI Backend (app/main.py)                       |
|  SecurityHeadersMiddleware  |  SlidingWindowRateLimiter  |  No text logging   |
+--------------------------------------+----------------------------------------+
                                       |
                                       v
+-------------------------------------------------------------------------------+
|                        Hybrid Risk Engine (app/analyzer.py)                   |
|                                                                               |
|  [Layer A: Rules]           [Layer B: ML Models]         [Layer C: Gemini]    |
|  14 manipulation tactics    TF-IDF + LogisticRegression  Optional explanation |
|  OTP warning vs request     SMS / Category / Conv / Call Exact-quote verified |
+--------------------------------------+----------------------------------------+
                                       |
                                       v
        Verdict: likely_scam | be_careful | looks_ok | not_sure + Safe Action
```

### Future WhatsApp Business Cloud API Roadmap

```text
User forwards suspicious message
        ↓
WhatsApp Business webhook
        ↓
PAUSE backend
        ↓
Shared risk engine
        ↓
Verdict and safe action returned
```

---

## 5. Dataset Sources, Inspection & Processing

All 7 workspace datasets were inspected using `scripts/inspect_datasets.py` (see [`docs/DATA_NOTES.md`](docs/DATA_NOTES.md) for full details).

| Raw Folder | Format | Raw Rows | Unique Texts | How Used in PAUSE |
|---|---|---:|---:|---|
| `scam-dataset/` | CSV (`sentinel_dataset_multiclass.csv`) | 14,000 | 14,000 | Model A (SMS binary + 4-class scam category) |
| `india-spam-sms/` | Parquet | 20,010 | 19,230 | Model A (Indian SMS spam/ham) |
| `ScamShield-IN/` | JSONL | 8,066 | 578 labeled | Filtered to 578 valid `legit`/`fraud` SMS rows |
| `sms+spam+collection/` *(expected `uci-sms-spam/`)* | Tab-separated (no header) | 5,574 | 5,171 | Model A (UCI SMS spam/ham baseline) |
| `scammer-conversation/` | CSV | 1,000 | 758 | Model B (Multi-turn conversations) |
| `scam-dialogue/` | CSV | 1,600 | 1,598 | Model B (Multi-turn scam dialogues) |
| `hinglish-call-dataset/` | CSV | 10,000 | 743 | Model C (Deduplicated Hinglish call snippets) |

### Key Data Engineering Decisions & Assumptions

1. **Folder discrepancy**: The UCI dataset exists on disk as `sms+spam+collection/SMSSpamCollection` rather than `uci-sms-spam/`. `inspect_datasets.py` and `prepare_data.py` handle both automatically.
2. **`ScamShield-IN` filtering**: 7,488 of 8,066 rows had `label: None` (unrelated general Q&A/medical text) and were filtered out, leaving 578 labeled fraud/legit rows.
3. **Strict deduplication before splitting**: `hinglish-call-dataset` had 10,000 rows generated from 743 unique texts, and `india-spam-sms` / `sms+spam+collection` / `scammer-conversation` also had duplicates. `scripts/prepare_data.py` normalizes text (`normalize_text`) and deduplicates within each modality before performing a deterministic (`random_state=42`) 70% / 15% / 15% stratified split (`train.csv`: 15,123; `val.csv`: 3,240; `eval_set.csv`: 3,243). Zero normalized texts overlap across splits.
4. **Security**: Arbitrary `.pkl` files inside raw datasets (e.g. `scam-dataset/scam_classifier_baseline.pkl`) are never loaded or executed. Raw dataset folders are excluded via `.gitignore` and verified via `scripts/check_repo_clean.sh`.

---

## 6. ML Architecture & Real Evaluation Results

Each model uses a `FeatureUnion` of word n-grams `(1, 2)` and character `char_wb` n-grams `(3, 5)` TF-IDF (`sublinear_tf=True`) + `LogisticRegression(class_weight="balanced")` tuned on `data/val.csv`. **Note**: Model scores are uncalibrated `predict_proba` scores, not calibrated real-world probabilities.

### Held-Out Model Metrics (`data/eval_set.csv`, from `artifacts/model_metadata.json`)

| Model | Eval Rows | Accuracy | Precision | Scam Recall | F1 | Legit FPR | Artifact Size |
|---|---:|---:|---:|---:|---:|---:|---:|
| `sms_classifier` | 2,777 | 0.9935 | 0.9934 | 0.9870 | 0.9902 | 0.0032 | 0.468 MB |
| `conversation_classifier` | 354 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0.0000 | 0.462 MB |
| `call_classifier` | 112 | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 0.0000 | 0.034 MB |
| `sms_category_classifier` (4-class) | 733 | 0.9795 | — | — | 0.9797 (macro) | — | 0.489 MB |

*(Note: `conversation_classifier` and `call_classifier` score 1.0000 on their held-out splits because the underlying `scam-dialogue`, `scammer-conversation`, and `hinglish-call-dataset` corpora are synthetic/templated. This is why PAUSE pairs ML with the explicit Rules Engine and evaluates on 42 handwritten realistic cases.)*

### Engine Comparison (`scripts/evaluate.py`, offline `use_llm=False`, `not_sure` tracked separately)

| Dataset | Engine | Decided / Total | Not Sure | Precision | Scam Recall | F1 | Legit FPR |
|---|---|---:|---:|---:|---:|---:|---:|
| `handwritten_cases.csv` | `rules_only` | 42 / 42 | 0 | 1.0000 | 1.0000 | 1.0000 | 0.0000 |
| `handwritten_cases.csv` | `ml_only` | 42 / 42 | 0 | 0.9545 | 0.9130 | 0.9333 | 0.0526 |
| `handwritten_cases.csv` | **`hybrid`** | **41 / 42** | **1** | **1.0000** | **1.0000** | **1.0000** | **0.0000** |
| `eval_set.csv` | `rules_only` | 3,243 / 3,243 | 0 | 0.9851 | 0.5574 | 0.7120 | 0.0049 |
| `eval_set.csv` | `ml_only` | 3,243 / 3,243 | 0 | 0.9949 | 0.9899 | 0.9924 | 0.0029 |
| `eval_set.csv` | **`hybrid`** | **3,181 / 3,243** | **62** | **0.9911** | **0.9902** | **0.9907** | **0.0049** |

See [`docs/EVAL.md`](docs/EVAL.md) for full confusion matrices, per-category counts, missed scams, and false alarms.

---

## 7. Installation & Running Locally

```bash
# 1. Install pinned dependencies (Python 3.12)
pip install -r requirements.txt

# 2. (Optional) Configure Gemini API key in .env
cp .env.example .env

# 3. Run data pipeline, training, and evaluation (already pre-generated in data/ and artifacts/)
python3 scripts/inspect_datasets.py
python3 scripts/prepare_data.py
python3 scripts/train_model.py
python3 scripts/evaluate.py

# 4. Run automated tests (works offline without API keys)
pytest -v

# 5. Start the FastAPI server + Web App
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Open `http://localhost:8000` in your browser.

---

## 8. Browser Extension

PAUSE includes a Chrome Manifest V3 extension in [`extension/`](extension/) for checking suspicious messages directly inside **Gmail Web**, **WhatsApp Web**, or any webpage. Results appear **inline** inside an isolated Shadow DOM card or directly inside the popup—no separate results window is opened.

- **Supported platforms**: Gmail Web (`https://mail.google.com/*`) and WhatsApp Web (`https://web.whatsapp.com/*`) only, plus right-click **Check with PAUSE** on selected webpage text. The extension does **not** support the Gmail mobile app or the native WhatsApp mobile app.
- **Privacy defaults**:
  - WhatsApp messages are **not** automatically monitored. **PAUSE mode** starts **OFF**; only a single clicked message bubble (or selected text) is analysed when you turn it **ON**, with zero contact names, phone numbers, or chat history sent.
  - Gmail Web works automatically like a contextual assistant (**Auto-check: ON** by default, with a visible **ON/OFF** toggle inside Gmail and Settings): when you open an individual email, PAUSE automatically checks the sender, subject, visible body, and link destinations and shows an unobtrusive inline verdict badge/card (clicking **Details** opens the full breakdown). Turning Auto-check **OFF** stops all automatic email analysis.
  - Host permissions for your backend server are requested per origin only via the **Allow access** / **Save** controls.
- **Verification note**: Extension extraction, inline Shadow DOM & popup rendering, permission flows, and background API logic are verified via automated `jsdom` fixture tests with mocked `chrome.*` APIs (`cd extension && npm test`). Live interactive Chrome browser testing against production `mail.google.com` and `web.whatsapp.com` accounts must be run manually after loading unpacked.

### Installation Steps
1. Start the PAUSE backend (`uvicorn app.main:app --host 0.0.0.0 --port 8000`) or use your deployed server URL.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select [`extension/`](extension/).
4. Open the PAUSE extension, click **Allow access** (or open Settings, enter your URL, and click **Save**) and verify **Test connection** shows `Connected.`.

See [`extension/README.md`](extension/README.md) for full details and troubleshooting.

---

## 8b. Android Companion App (Share to PAUSE)

The [`android/`](android/) directory contains a native Kotlin + Jetpack Compose companion app for WhatsApp on Android phones:

- Uses Android's standard `ACTION_SEND` (`text/plain`) share intent so users can share any suspicious WhatsApp message directly to **Check with PAUSE** without copying and pasting.
- Submits `{"text": "...", "channel": "whatsapp"}` to the same FastAPI `/api/analyze` backend and renders the verdict (`LIKELY SCAM`, `BE CAREFUL`, `LOOKS OK`, `NOT SURE`), suspicious phrases, tactics, extracted links, and safe actions.
- **Platform limitation**: WhatsApp does not offer a public API to read personal chats automatically on Android, so PAUSE uses explicit Share-to-PAUSE intents (never reading private databases or bypassing encryption).

See [`android/README.md`](android/README.md) for build and installation instructions.

---

## 9. API Documentation

- `GET /healthz` — Service status, loaded ML models, and whether Gemini is configured.
- `POST /api/analyze` — Analyze `{ "text": "...", "channel": "whatsapp", "sender": "..." }`. Returns `verdict`, `confidence`, `headline`, `summary`, `scam_type`, `stage`, `tactics`, `evidence_phrases`, `safe_action`, `do_not`, `check_with_someone_message`, `whatsapp_share_url`, `analysis_mode`, `ml_signal`.
- `GET /api/examples` — Returns 8 curated scam and legitimate examples.
- `POST /api/whatsapp-link` — Builds a safe `https://wa.me/?text=...` link.
- `GET /api/eval` — Returns evaluation metrics and model metadata JSON.
- `GET /`, `GET /whatsapp-demo`, `GET /install`, `GET /eval`, `GET /privacy` — Web UI pages (note: `/whatsapp-demo` is an interactive prototype simulator, not connected to real WhatsApp accounts).

---

## 10. URLhaus Threat Intelligence

PAUSE integrates the official **abuse.ch URLhaus API** (`POST https://urlhaus-api.abuse.ch/v1/url/`) via [`app/services/urlhaus_service.py`](app/services/urlhaus_service.py) and [`app/url_extractor.py`](app/url_extractor.py) as an external malware-link intelligence layer alongside PAUSE's Rules Engine and ML models.

- **What URLhaus does & detects**: Checks HTTP/HTTPS URLs extracted from plain-text messages and HTML email `<a href>` destinations against URLhaus's community feed of known **malware-distribution URLs** (returning threat type, URL status, date added, tags, blacklists, and payload metadata).
- **How it contributes to PAUSE's verdict**:
  - When URLhaus returns `ok` (`match_found`), PAUSE adds a high-severity `malware_url_urlhaus` indicator, elevates the verdict to `likely_scam`, and advises the user not to open or download anything from the link.
  - When URLhaus returns `no_results`, PAUSE reports **"URL not found in URLhaus database."** — it **never** claims the URL is safe and never downgrades existing rules/ML warnings.
  - Lookups are deduplicated and cached in memory (`URLHAUS_CACHE_TTL_SECONDS`, default `900` seconds) with strict request timeouts (`URLHAUS_TIMEOUT_SECONDS`, default `5.0` seconds).
- **How to obtain an Auth-Key & configure `.env`**:
  1. Register for a free Community Auth-Key at https://auth.abuse.ch/ (URLhaus API documentation: https://urlhaus-api.abuse.ch/).
  2. Copy `.env.example` to `.env` (gitignored) and set:
     ```env
     URLHAUS_AUTH_KEY=your_auth_key_here
     ```
  3. The key stays strictly on the backend and is never sent to browsers, extensions, or logs.
- **Limitations**: URLhaus specializes in malware-distribution URLs rather than all social-engineering or credential-phishing domains. A URL not listed in URLhaus can still be a phishing scam, which is why PAUSE combines URLhaus with its ML classifiers and 14 manipulation-tactic rules.

---

## 11. Privacy, Security & Limitations

- **Privacy**: User messages are processed in memory and never logged or stored permanently. If `GEMINI_API_KEY` is configured, message text (up to 2,500 chars) is sent to Google Gemini for explanation only; without the key, zero data leaves the server. The browser Rescue complaint generator runs 100% locally in the browser.
- **WhatsApp Scope**: WhatsApp Web protection works strictly on **user-selected text** via the Chrome extension context menu—PAUSE never monitors or scrapes a user's WhatsApp inbox.
- **Limitations**:
  - Uncalibrated ML scores can disagree on novel slang or non-English regional scripts beyond Hinglish.
  - Synthetic conversation/call datasets yield high held-out metrics that do not automatically guarantee identical real-world call transcript accuracy.
  - Docker CLI was not installed on the local environment (`Dockerfile` is ready for Render/Cloud Run).

---

## 11. Deployment

See [`DEPLOY.md`](DEPLOY.md) for Render, Google Cloud Run, and Chrome Extension production setup.
