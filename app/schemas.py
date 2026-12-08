"""Pydantic v2 request and response schemas for PAUSE API."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

ChannelType = Literal["sms", "whatsapp", "phone_call", "email", "gmail", "website", "social_media", "other"]
VerdictType = Literal["likely_scam", "be_careful", "looks_ok", "not_sure"]
ConfidenceType = Literal["high", "medium", "low"]
StageType = Literal["approach", "hook", "both", "none"]
SeverityType = Literal["high", "medium", "low"]


class AnalyzeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=6000, description="Suspicious message or transcript text")
    channel: ChannelType = Field(default="whatsapp", description="Where the message was received")
    sender: str | None = Field(default=None, max_length=160, description="Optional sender name/number")
    allow_external_ai: bool = Field(
        default=False,
        description="Explicit user consent to send text to external Gemini AI for plain-language explanation",
    )
    allow_url_reputation: bool = Field(
        default=False,
        description="Explicit user consent to send extracted URLs to external URLhaus reputation lookup",
    )

    @field_validator("text")
    @classmethod
    def strip_and_validate_text(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Message text cannot be blank.")
        return cleaned

    @field_validator("sender")
    @classmethod
    def clean_sender(cls, v: str | None) -> str | None:
        if v is None:
            return None
        s = v.strip()
        return s or None


class TacticMatch(BaseModel):
    id: str
    label: str
    matched_phrase: str
    explanation: str
    severity: SeverityType


class SafeAction(BaseModel):
    headline: str
    steps: list[str]


class MLSignal(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    model_name: str
    predicted_class: Literal["scam", "legit", "unavailable"]
    predicted_category: str | None = None
    score: float = Field(ge=0.0, le=1.0)
    reliable: bool
    note: str


class URLPayloadSummary(BaseModel):
    filename: str | None = None
    file_type: str | None = None
    signature: str | None = None


class URLIntelligenceItem(BaseModel):
    url: str
    hostname: str
    match_status: Literal["match_found", "not_found", "invalid_url", "unavailable"]
    threat_type: str | None = None
    url_status: str | None = None
    date_added: str | None = None
    tags: list[str] = Field(default_factory=list)
    blacklists: dict[str, str] = Field(default_factory=dict)
    payloads: list[URLPayloadSummary] = Field(default_factory=list)
    urlhaus_id: str | None = None
    is_shortener: bool = False
    message: str
    source: Literal["URLhaus"] = "URLhaus"


URLStatusSummaryType = Literal["confirmed_malicious", "suspicious", "unknown_unverified", "none"]


class AnalyzeResponse(BaseModel):
    verdict: VerdictType
    confidence: ConfidenceType
    headline: str
    summary: str
    scam_type: str
    stage: StageType
    tactics: list[TacticMatch]
    evidence_phrases: list[str]
    safe_action: SafeAction
    do_not: list[str]
    check_with_someone_message: str
    whatsapp_share_url: str
    analysis_mode: str
    ml_signal: MLSignal
    url_intelligence: list[URLIntelligenceItem] = Field(default_factory=list)
    url_status_summary: URLStatusSummaryType = "none"
    what_this_does_not_prove: str = (
        "Automated checks cannot guarantee a message is safe. Always verify payment requests, "
        "unexpected links, and account warnings through official apps or websites."
    )
    detected_language: str = "en"
    external_services_used: list[str] = Field(default_factory=list)


class LLMExplanation(BaseModel):
    summary: str = Field(..., min_length=5, max_length=600)
    quoted_phrases: list[str] = Field(default_factory=list, max_length=8)
    additional_advice: list[str] = Field(default_factory=list, max_length=4)


class WhatsAppLinkRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)

    @field_validator("message")
    @classmethod
    def clean_msg(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Message cannot be empty.")
        return s


class WhatsAppLinkResponse(BaseModel):
    url: str


class ExampleItem(BaseModel):
    id: str
    label: str
    channel: ChannelType
    sender: str | None = None
    text: str
    kind: Literal["scam", "legit"]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    models_loaded: dict[str, bool]
    llm_configured: bool
    urlhaus_configured: bool = False
    version: str
