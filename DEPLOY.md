# Deploying PAUSE

PAUSE ships as a stateless Python 3.12 FastAPI service with pre-trained scikit-learn artifacts (`artifacts/*.joblib`) and static web assets (`static/`). It works out of the box **without** `GEMINI_API_KEY` (using the Rules Engine + ML models) and optionally enhances explanations when `GEMINI_API_KEY` is configured.

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | *(empty)* | Optional Google Gemini API key for plain-language explanations. |
| `LLM_PROVIDER` | `gemini` | LLM provider identifier. |
| `LLM_MODEL` | `gemini-2.0-flash` | Gemini model name. |
| `ALLOWED_ORIGINS` | `*` | Comma-separated CORS origins (e.g. `https://your-app.onrender.com,chrome-extension://<id>`). |
| `PORT` | `8000` | HTTP listen port. |
| `MAX_TEXT_LENGTH` | `6000` | Max characters accepted by `POST /api/analyze`. |
| `RATE_LIMIT_PER_MINUTE` | `60` | Per-IP POST rate limit. |

---

## Option 1: Render (Docker Web Service)

1. Push your repository to GitHub (verify first with `bash scripts/check_repo_clean.sh` that raw datasets and `.env` are excluded).
2. In Render, choose **New + -> Web Service** and connect your GitHub repo.
3. Select **Docker** as the runtime (Render reads the root `Dockerfile`).
4. Add environment variables (`ALLOWED_ORIGINS=*`, optional `GEMINI_API_KEY`).
5. Set Health Check Path to `/healthz`.
6. Deploy and copy your live `https://<service>.onrender.com` URL.

## Option 2: Google Cloud Run

```bash
# Build and deploy from source using Cloud Build + Cloud Run
gcloud run deploy pause-scam-shield \
  --source . \
  --platform managed \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars "ALLOWED_ORIGINS=*,LLM_PROVIDER=gemini,LLM_MODEL=gemini-2.0-flash"
```

To add an optional Gemini key on Cloud Run:

```bash
gcloud run services update pause-scam-shield \
  --region asia-south1 \
  --set-env-vars "GEMINI_API_KEY=your_key_here"
```

## Connecting the Chrome Extension to Production

1. Open Chrome → right-click the **PAUSE** extension icon → **Options**.
2. Enter your deployed HTTPS URL (for example, `https://pause-scam-shield.onrender.com`).
3. Click **Save & Test Connection** to verify `/healthz` responds `200 OK`.

## Local Docker Note

`Dockerfile` and `.dockerignore` are included and ready for Render/Cloud Run. Note: `docker` CLI was not installed on the local build machine, so `docker build` should be verified in a Docker-enabled environment or CI/CD runner.
