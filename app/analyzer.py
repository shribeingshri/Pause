"""Hybrid Risk Engine combining Layer A (Rules), Layer B (ML), and Layer C (Optional LLM)."""

from __future__ import annotations

from app.config import get_settings
from app.language import detect_language
from app.llm import explain_with_llm
from app.ml import ModelRegistry, get_model_registry
from app.rules import RulesResult, analyze_rules
from app.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    ConfidenceType,
    MLSignal,
    SafeAction,
    StageType,
    TacticMatch,
    URLIntelligenceItem,
    URLStatusSummaryType,
    VerdictType,
)
from app.security import external_api_budget
from app.services.urlhaus_service import check_urls_with_urlhaus
from app.url_extractor import extract_urls
from app.utils import build_whatsapp_link, filter_exact_substrings

SCAM_TYPE_LABELS = {
    "authority_digital_arrest": "Digital Arrest / Police or Govt Impersonation",
    "kyc_bank": "Bank KYC / OTP / Account Block Scam",
    "parcel_romance_extortion": "Fake Courier / Emergency Money Scam",
    "job_offer": "Fake Job / Task Deposit Scam",
    "financial_investment": "Investment / Loan Fee Scam",
    "reward_lottery": "Fake Lottery / Cashback Scam",
    "tech_support": "Tech Support / Remote-Access Scam",
    "general_scam_spam": "Suspicious Fraud / Spam Message",
    "legit": "No Scam Pattern Detected",
}


def _determine_verdict(rules: RulesResult, ml: MLSignal) -> tuple[VerdictType, ConfidenceType]:
    """Fuse rules and ML signals safely, prioritizing low false positives on warnings."""
    high_risk_tactics = {"credential_request", "install_remote_app", "fear_threat_arrest", "unusual_payment"}
    rule_ids = {t.id for t in rules.tactics}
    has_critical_tactic = bool(rule_ids & high_risk_tactics)

    # 1. Protective bank OTP warnings / transaction alerts without scam tactics
    if rules.legit_warning_detected:
        return "looks_ok", "high"

    # 2. Critical tactic fired -> NEVER looks_ok
    if has_critical_tactic:
        if len(rules.tactics) >= 2 or (ml.predicted_class == "scam" and ml.score >= 0.55):
            return "likely_scam", "high"
        return "likely_scam", "medium"

    # 3. Multiple rules or strong rule + ML agreement
    if rules.rule_score >= 0.45 and ml.predicted_class == "scam" and ml.score >= 0.55:
        return "likely_scam", "high"
    if rules.rule_score >= 0.45:
        return "be_careful", "medium"

    # 4. Single medium/low rule + ML agreement
    if len(rules.tactics) >= 1 and ml.predicted_class == "scam" and ml.score >= 0.65:
        return "likely_scam", "medium"
    if len(rules.tactics) >= 1:
        return "be_careful", "medium"

    # 5. Zero rules fired — rely carefully on ML without over-alarming
    if ml.predicted_class == "unavailable":
        return "not_sure", "low"
    if ml.predicted_class == "scam":
        # Strong disagreement: high ML score but zero manipulation rules matched
        if ml.score >= 0.85:
            return "be_careful", "low"
        if ml.score >= 0.55:
            return "not_sure", "low"
        return "not_sure", "low"

    # ML says legit and zero rules fired
    if ml.score <= 0.30 and ml.reliable:
        return "looks_ok", "high"
    if ml.score < 0.50:
        return "looks_ok", "medium"
    return "not_sure", "low"


def _determine_stage(rules: RulesResult, verdict: VerdictType) -> StageType:
    if verdict == "looks_ok":
        return "none"
    ids = {t.id for t in rules.tactics}
    hook_ids = {
        "fear_threat_arrest",
        "authority_impersonation",
        "secrecy_isolation",
        "stay_on_line",
        "unusual_payment",
        "credential_request",
        "install_remote_app",
        "emotional_family_emergency",
    }
    approach_ids = {"link_or_download", "too_good_reward", "upfront_fee", "channel_switch", "identity_channel_mismatch", "urgency_deadline"}
    has_hook = bool(ids & hook_ids)
    has_approach = bool(ids & approach_ids)
    if has_hook and has_approach:
        return "both"
    if has_hook:
        return "hook"
    if has_approach:
        return "approach"
    return "approach" if verdict in {"likely_scam", "be_careful"} else "none"


def _build_guidance(
    verdict: VerdictType,
    scam_type: str,
    rules: RulesResult,
) -> tuple[str, str, SafeAction, list[str], str]:
    ids = {t.id for t in rules.tactics}

    if verdict == "likely_scam":
        headline = "Pause. This shows strong signs of a scam."
        summary = (
            "Multiple manipulation signals were found. Scammers try to rush or scare you before you can check with someone you trust."
        )
        if "credential_request" in ids:
            safe_headline = "Do not share any OTP, PIN, password, or card details."
            steps = [
                "Stop replying or hang up right away.",
                "Never read out or type an OTP or UPI PIN—not even for 'verification' or 'refunds'.",
                "If you are worried about your bank account, open your official banking app directly or call the number on the back of your card.",
            ]
        elif "fear_threat_arrest" in ids or scam_type == "authority_digital_arrest":
            safe_headline = "Hang up immediately. Real police never do 'digital arrest'."
            steps = [
                "Disconnect the call or video call—do not stay on the line.",
                "Indian law enforcement never conducts arrests over Skype/WhatsApp video or demands money into 'verification accounts'.",
                "Tell a family member or trusted friend right away, and report the caller at 1930 or cybercrime.gov.in.",
            ]
        elif "install_remote_app" in ids or scam_type == "tech_support":
            safe_headline = "Do not install any screen-sharing or remote-access app."
            steps = [
                "Do not download AnyDesk, TeamViewer, QuickSupport, or RustDesk.",
                "If already installed, uninstall it immediately and disconnect from the internet.",
                "Contact your bank from another phone if you opened any banking app while sharing your screen.",
            ]
        else:
            safe_headline = "Do not send money, click links, or share personal details."
            steps = [
                "Stop all contact and take 5 minutes to breathe.",
                "Verify independently using an official website, app, or saved phone number.",
                "Share this warning with someone you trust before taking any action.",
            ]
        do_not = [
            "Do not transfer money, pay processing fees, or buy gift cards.",
            "Do not share OTPs, ATM/UPI PINs, CVV, Aadhaar, or PAN photos.",
            "Do not click shortened or unfamiliar links in the message.",
            "Do not keep it a secret if someone asks you not to tell your family.",
        ]
        share_msg = (
            f"Hi, I got a suspicious message ({SCAM_TYPE_LABELS.get(scam_type, 'possible scam')}) "
            "and PAUSE flagged it as likely_scam. Can you help me double-check before I reply or pay?"
        )
        return headline, summary, SafeAction(headline=safe_headline, steps=steps), do_not, share_msg

    if verdict == "be_careful":
        headline = "Be careful. There are warning signs here."
        summary = (
            "This message contains signals commonly used in scams. Do not act on urgency or unverified links until you confirm independently."
        )
        safe_action = SafeAction(
            headline="Verify independently before replying, clicking, or paying.",
            steps=[
                "Do not use phone numbers or links provided inside this message.",
                "Check directly inside the official app or call the person on their saved number.",
                "Ask a trusted friend or family member for a second opinion.",
            ],
        )
        do_not = [
            "Do not rush because of a deadline.",
            "Do not pay upfront fees or share OTPs/PINs.",
        ]
        share_msg = "Hi, can you take a quick look at this message I received? Something about it feels urgent or unusual."
        return headline, summary, safe_action, do_not, share_msg

    if verdict == "not_sure":
        headline = "Not sure yet — verify independently first."
        summary = (
            "The text did not match clear scam manipulation rules, or our signals disagreed. Treat unexpected requests cautiously."
        )
        safe_action = SafeAction(
            headline="Check directly through an official or trusted channel.",
            steps=[
                "If it mentions a bank, delivery, or relative, contact them using a number you already trust.",
                "Avoid clicking links if you were not expecting this message.",
            ],
        )
        do_not = [
            "Do not share sensitive codes or transfer money without confirming in person or via official app.",
        ]
        share_msg = "Hi, I received an unexpected message and I'm not sure if it's genuine. Can you help me check?"
        return headline, summary, safe_action, do_not, share_msg

    # looks_ok -> displayed as "No strong scam signals found"
    if rules.legit_warning_detected:
        headline = "No strong scam signals found — appears to be a standard safety warning."
        summary = (
            "No strong scam signals found. This looks like a standard alert or reminder telling you NOT to share your OTP/PIN. "
            "This does not guarantee that the message is legitimate—verify unexpected requests through official apps or websites."
        )
    else:
        headline = "No strong scam signals found."
        summary = (
            "No strong scam signals found. This does not guarantee that the message is legitimate. "
            "Verify payment requests, unexpected links, and account warnings through the organization's official website or application."
        )
    safe_action = SafeAction(
        headline="Verify independently if anything feels unexpected.",
        steps=[
            "Never share your OTP, ATM/UPI PIN, or password with anyone—even if they claim to be bank staff.",
            "Verify payment requests, unexpected links, and account warnings directly inside the official app or website.",
        ],
    )
    do_not = [
        "Do not share OTPs or PINs with anyone who calls asking for them.",
        "Do not open unexpected links without verifying the official domain.",
    ]
    share_msg = "Hi, I checked this message with PAUSE and no strong scam signals were found, though I still want to double-check."
    return headline, summary, safe_action, do_not, share_msg


def analyze_message(
    req: AnalyzeRequest,
    registry: ModelRegistry | None = None,
    use_llm: bool = True,
    use_urlhaus: bool = True,
) -> AnalyzeResponse:
    """Run the PAUSE risk engine (URLhaus + Rules + ML + optional LLM) and return AnalyzeResponse."""
    settings = get_settings()
    reg = registry if registry is not None else get_model_registry()
    lang_info = detect_language(req.text)
    external_services_used: list[str] = []

    # 1. Extract URLs safely; query URLhaus ONLY with explicit user consent + budget
    extracted_urls = extract_urls(
        req.text,
        max_urls=settings.urlhaus_max_urls,
        max_url_length=settings.max_url_length,
    )
    url_intel: list[URLIntelligenceItem] = []
    if use_urlhaus and req.allow_url_reputation and extracted_urls:
        if external_api_budget.consume("urlhaus", settings.urlhaus_daily_budget):
            url_intel = check_urls_with_urlhaus(extracted_urls)
            external_services_used.append("urlhaus")
        else:
            url_intel = [
                URLIntelligenceItem(
                    url=u.url,
                    hostname=u.hostname,
                    match_status="unavailable",
                    is_shortener=u.is_shortener,
                    message="Daily URL reputation lookup budget reached; treat unverified links with caution.",
                )
                for u in extracted_urls
            ]
    urlhaus_matches = [item for item in url_intel if item.match_status == "match_found"]

    # 2. Run existing rules engine and ML classifier
    rules_res = analyze_rules(req.text, channel=req.channel, sender=req.sender)
    ml_signal = reg.predict(req.text, channel=req.channel)
    verdict, confidence = _determine_verdict(rules_res, ml_signal)

    # 2b. Multilingual safety guard: do not let English TF-IDF claim looks_ok on experimental scripts
    if lang_info.supported_tier == "experimental" and verdict == "looks_ok":
        verdict = "not_sure"
        confidence = "low"

    # 3. Combine URLhaus match as a high-severity threat indicator (never downgrading on not_found)
    combined_tactics = list(rules_res.tactics)
    matched_phrases = list(rules_res.matched_phrases)
    if urlhaus_matches:
        verdict = "likely_scam"
        confidence = "high"
        first_match = urlhaus_matches[0]
        raw_match = next((u.raw_match for u in extracted_urls if u.url == first_match.url), first_match.url)
        phrase = raw_match if raw_match in req.text else first_match.url
        combined_tactics.insert(
            0,
            TacticMatch(
                id="malware_url_urlhaus",
                label="Known Malware-Distribution URL (URLhaus)",
                matched_phrase=phrase,
                explanation=(
                    f"URLhaus threat intelligence matched this URL as {first_match.threat_type or 'malware_download'}. "
                    "Do not open the link or download anything from it."
                ),
                severity="high",
            ),
        )
        if phrase not in matched_phrases:
            matched_phrases.insert(0, phrase)

    # 3b. Determine structured URL status summary (never treat unknown URLs as safe)
    tactic_ids = {t.id for t in combined_tactics}
    if urlhaus_matches:
        url_status_summary: URLStatusSummaryType = "confirmed_malicious"
    elif "link_or_download" in tactic_ids or any(u.is_shortener for u in extracted_urls):
        url_status_summary = "suspicious"
    elif extracted_urls:
        url_status_summary = "unknown_unverified"
    else:
        url_status_summary = "none"

    stage = _determine_stage(rules_res, verdict)

    # Resolve scam_type cleanly
    if verdict == "looks_ok":
        scam_type = "legit"
    elif urlhaus_matches:
        scam_type = "malware_distribution"
    elif rules_res.inferred_scam_type and rules_res.inferred_scam_type != "general_scam_spam":
        scam_type = rules_res.inferred_scam_type
    elif ml_signal.predicted_category:
        scam_type = ml_signal.predicted_category
    elif rules_res.inferred_scam_type:
        scam_type = rules_res.inferred_scam_type
    else:
        scam_type = "general_scam_spam"

    headline, summary, safe_action, do_not, share_msg = _build_guidance(verdict, scam_type, rules_res)
    if lang_info.supported_tier == "experimental" and verdict == "not_sure":
        headline = f"Not sure — {lang_info.code.upper()} detection is experimental."
        summary = (
            f"This message uses an experimental regional script ({lang_info.script}). "
            "PAUSE's trained ML models are currently evaluated only on English and Hinglish, "
            "so no strong conclusion can be drawn automatically. Verify directly through official apps or trusted contacts."
        )

    if urlhaus_matches:
        headline = "High risk: Known malware-distribution link detected."
        summary = (
            "URLhaus threat intelligence identified a link in this message as a known malware-distribution URL. "
            "Do not open it or download any files."
        )
        safe_action = SafeAction(
            headline="Do not open this link or download any files from it.",
            steps=[
                "Delete or ignore this message immediately—do not tap the link.",
                "If you already opened the link or downloaded a file, delete the file, turn off mobile data/Wi-Fi briefly, and run a security scan.",
                "Warn the sender through another trusted channel if their account may be compromised.",
            ],
        )

    evidence_phrases = filter_exact_substrings(matched_phrases, req.text)

    mode_parts = ["rules"]
    if ml_signal.predicted_class != "unavailable":
        mode_parts.append("ml")
    if url_intel:
        mode_parts.append("urlhaus")

    if use_llm and req.allow_external_ai and settings.llm_enabled:
        if external_api_budget.consume("gemini", settings.gemini_daily_budget):
            llm_res = explain_with_llm(req.text, verdict=verdict, tactics=combined_tactics, ml_signal=ml_signal)
            if llm_res is not None:
                mode_parts.append("llm")
                external_services_used.append("gemini")
                summary = llm_res.summary
                evidence_phrases = filter_exact_substrings(evidence_phrases + llm_res.quoted_phrases, req.text)
                for tip in llm_res.additional_advice:
                    if tip not in safe_action.steps:
                        safe_action.steps.append(tip)

    what_this_does_not_prove = (
        "No automated detector can guarantee 100% accuracy or prove a message or unflagged URL is safe. "
        "Always verify unexpected payment requests, links, and account warnings through official websites or apps."
    )

    return AnalyzeResponse(
        verdict=verdict,
        confidence=confidence,
        headline=headline,
        summary=summary,
        scam_type=scam_type,
        stage=stage,
        tactics=combined_tactics,
        evidence_phrases=evidence_phrases,
        safe_action=safe_action,
        do_not=do_not,
        check_with_someone_message=share_msg,
        whatsapp_share_url=build_whatsapp_link(share_msg),
        analysis_mode="+".join(mode_parts),
        ml_signal=ml_signal,
        url_intelligence=url_intel,
        url_status_summary=url_status_summary,
        what_this_does_not_prove=what_this_does_not_prove,
        detected_language=lang_info.code,
        external_services_used=external_services_used,
    )
