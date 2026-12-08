"""FastAPI application entrypoint for PAUSE."""

from __future__ import annotations

import json
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app import __version__
from app.analyzer import analyze_message
from app.config import ROOT_DIR, get_settings
from app.ml import get_model_registry
from app.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ExampleItem,
    HealthResponse,
    WhatsAppLinkRequest,
    WhatsAppLinkResponse,
)
from app.security import SecurityHeadersMiddleware
from app.utils import build_whatsapp_link

# Never log user message contents
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("pause")

STATIC_DIR = ROOT_DIR / "static"

EXAMPLES: list[ExampleItem] = [
    ExampleItem(
        id="digital_arrest",
        label="Fake digital arrest",
        channel="phone_call",
        sender="Unknown (+91-98xxx)",
        text="This is Inspector Verma from Mumbai Cyber Crime. Your Aadhaar was used in a money laundering parcel. You are under digital arrest. Stay on this Skype video call and do not inform anyone or police will arrest you in 1 hour.",
        kind="scam",
    ),
    ExampleItem(
        id="bank_kyc",
        label="Bank KYC scam",
        channel="whatsapp",
        sender="Unknown number",
        text="HDFC Alert: Your KYC has expired and your bank account will be frozen tonight. Click http://hdfc-kyc-update.xyz and enter your netbanking password and OTP to reactivate.",
        kind="scam",
    ),
    ExampleItem(
        id="courier_fee",
        label="Fake courier fee",
        channel="sms",
        sender="AD-INDPST",
        text="India Post: Your parcel could not be delivered due to incomplete address. Pay Rs 25 re-delivery fee at https://indiapost-track-fee.top within 12 hours or item will be returned.",
        kind="scam",
    ),
    ExampleItem(
        id="job_offer",
        label="Fake job offer",
        channel="whatsapp",
        sender="+91-80xxx",
        text="Congratulations! You are selected for Amazon part-time WFH job. Earn Rs 4,500 daily just by liking videos. Join our Telegram @hr_task_earn and pay Rs 999 refundable deposit to start.",
        kind="scam",
    ),
    ExampleItem(
        id="family_emergency",
        label="Family emergency scam",
        channel="whatsapp",
        sender="Friend's number",
        text="Papa my phone broke and I am calling from a friend's number. I am in hospital after a minor accident and need Rs 18,000 urgently on this UPI ID. Please don't call my old number, send fast.",
        kind="scam",
    ),
    ExampleItem(
        id="legit_bank",
        label="Legitimate bank alert",
        channel="sms",
        sender="AX-AXISBK",
        text="Axis Bank: Acct XX4521 debited with INR 849.00 on 04-Dec-26 at BigBasket. Avl Bal INR 24,150.40. Call 18604195555 if not done by you.",
        kind="legit",
    ),
    ExampleItem(
        id="legit_otp",
        label="Genuine OTP warning",
        channel="sms",
        sender="HD-HDFCBK",
        text="HDFC Bank: 482910 is your OTP for Rs 1,250.00 transaction at Amazon India. Valid for 10 mins. NEVER share this OTP with anyone including bank staff.",
        kind="legit",
    ),
    ExampleItem(
        id="legit_personal",
        label="Normal personal chat",
        channel="whatsapp",
        sender="Maa",
        text="Hey Maa, I reached Pune safely! Traffic was heavy near the expressway. Will call you after dinner around 9 PM.",
        kind="legit",
    ),
]


@asynccontextmanager
async def lifespan(_app: FastAPI):
    registry = get_model_registry()
    logger.info("PAUSE started | models_loaded=%s", registry.loaded_status)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    settings.validate_production_security()
    app = FastAPI(
        title="PAUSE — AI-Powered Scam Detection API",
        version=__version__,
        description="Hybrid scam manipulation detector (Rules + ML + optional URLhaus + optional Gemini explanation).",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )
    app.add_middleware(SecurityHeadersMiddleware)

    if STATIC_DIR.exists():
        app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

    @app.get("/healthz/live")
    def healthz_live() -> dict[str, str]:
        """Liveness probe: confirms the FastAPI process is running."""
        return {"status": "alive", "version": __version__}

    @app.get("/healthz/ready")
    def healthz_ready():
        """Readiness probe: confirms core ML models are initialized without exposing secrets."""
        reg = get_model_registry()
        models = reg.loaded_status
        ready = bool(models.get("sms_classifier"))
        payload = {"status": "ready" if ready else "not_ready", "models_loaded": models, "version": __version__}
        if not ready:
            return JSONResponse(status_code=503, content=payload)
        return payload

    @app.get("/healthz", response_model=HealthResponse)
    def healthz() -> HealthResponse:
        reg = get_model_registry()
        return HealthResponse(
            status="ok",
            models_loaded=reg.loaded_status,
            llm_configured=settings.llm_enabled,
            urlhaus_configured=settings.urlhaus_enabled,
            version=__version__,
        )

    @app.get("/api/examples", response_model=list[ExampleItem])
    def get_examples() -> list[ExampleItem]:
        return EXAMPLES

    @app.post("/api/analyze", response_model=AnalyzeResponse)
    def post_analyze(payload: AnalyzeRequest) -> AnalyzeResponse:
        # Privacy: do not log payload.text or payload.sender
        reg = get_model_registry()
        return analyze_message(payload, registry=reg, use_llm=True)

    @app.post("/api/whatsapp-link", response_model=WhatsAppLinkResponse)
    def post_whatsapp_link(payload: WhatsAppLinkRequest) -> WhatsAppLinkResponse:
        return WhatsAppLinkResponse(url=build_whatsapp_link(payload.message))

    @app.get("/api/eval")
    def get_eval_report() -> dict:
        eval_path = settings.artifacts_dir / "eval_report.json"
        meta_path = settings.artifacts_dir / "model_metadata.json"
        if not eval_path.exists() and not meta_path.exists():
            raise HTTPException(status_code=404, detail="Evaluation report not generated yet.")
        result: dict = {}
        if eval_path.exists():
            result["evaluation"] = json.loads(eval_path.read_text(encoding="utf-8"))
        if meta_path.exists():
            result["model_metadata"] = json.loads(meta_path.read_text(encoding="utf-8"))
        return result

    @app.get("/", include_in_schema=False)
    def serve_index():
        return _serve_static_html("index.html")

    @app.get("/privacy", include_in_schema=False)
    def serve_privacy():
        return _serve_static_html("privacy.html")

    @app.get("/eval", include_in_schema=False)
    def serve_eval():
        return _serve_static_html("eval.html")

    @app.get("/install", include_in_schema=False)
    def serve_install():
        return _serve_static_html("install.html")

    @app.get("/whatsapp-demo", include_in_schema=False)
    def serve_whatsapp_demo():
        return _serve_static_html("whatsapp_demo.html")

    return app


def _serve_static_html(filename: str) -> FileResponse:
    path = STATIC_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"{filename} not found.")
    return FileResponse(path, media_type="text/html; charset=utf-8")


app = create_app()
