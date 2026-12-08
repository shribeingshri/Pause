"""Layer A: Rule-based manipulation & HOOK tactic detector for PAUSE."""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.language import strip_zero_width
from app.schemas import ChannelType, SeverityType, TacticMatch

PROTECTIVE_WARNING_RE = re.compile(
    r"\b(?:"
    r"(?:never|do\s+not|don't|dont|not)\s+(?:share|disclose|give|reveal|tell|forward|send)\s+(?:this|your|the)?\s*(?:otp|pin|cvv|code|password|passcode)"
    r"|(?:never|does\s+not|doesn't|will\s+never)\s+(?:call|ask|asks|request)\s+(?:for|you\s+for)?\s*(?:otp|pin|cvv|password|confidential|code)"
    r"|share\s+(?:this\s+)?(?:otp|code)\s+only\s+with\s+(?:the\s+)?delivery"
    r"|at\s+(?:your\s+)?doorstep"
    r"|if\s+(?:you\s+)?did\s+not\s+(?:initiate|make|do)\s+this"
    r"|if\s+(?:not\s+done\s+by\s+you|unrecognized)"
    r")\b",
    re.IGNORECASE,
)

# Legitimate transactional alert patterns (never treat as legit if phishing action is present)
LEGIT_TRANSACTION_RE = re.compile(
    r"\b(?:"
    r"(?:is\s+your\s+(?:otp|one[- ]time\s+password|verification\s+code)|delivery\s+otp\s+is)"
    r"|(?:acct|account|a/c)\s+[x*\d]+\s+(?:has\s+been\s+)?(?:debited|credited)"
    r"|(?:rs\.?|inr)\s*[\d,]+\s+debited\s+from\s+account\s+ending"
    r"|upi\s+payment\s+of\s+(?:rs\.?|inr)\s*[\d,]+\s+was\s+successfully\s+sent"
    r"|avl\s+bal\s+(?:inr|rs\.?)|available\s+balance\s*:\s*(?:rs\.?|inr)"
    r"|pnr\s+\d+\s+confirmed"
    r"|(?:update\s+request|srn)\s+\d+\s+has\s+been\s+approved"
    r"|(?:order\s+#?\d+\s+is\s+out\s+for\s+delivery|order\s+#?\d+\s+has\s+been\s+shipped|return\s+request\s+for\s+order\s+#?\d+\s+has\s+been\s+approved)"
    r")\b",
    re.IGNORECASE,
)

PHISHING_ACTION_RE = re.compile(
    r"\b(?:"
    r"click\s+here\s+to\s+(?:reverse|cancel|block|verify|update|claim)"
    r"|reverse\s+it\s+(?:here|and\s+secure|now)"
    r"|[a-z0-9-]+-(?:fraud|kyc|verify|secure|refund|update|alert|support)\.[a-z]{2,}"
    r")\b",
    re.IGNORECASE,
)

CREDENTIAL_REQUEST_RE = re.compile(
    r"\b(?:"
    r"(?:share|send|tell|give|provide|confirm|enter|type|reply(?:\s+with)?|forward|disclose|verify)\s+(?:your|the|me|us)?\s*(?:\d[- ]*digit\s+)?(?:otp|one[- ]time\s+password|atm\s+pin|upi\s+pin|mpin|pin|cvv|password|passcode|net\s*banking(?:\s+password)?|card\s+details|aadhaar\s+number|pan\s+details)"
    r"|(?:apna|apni)\s+(?:otp|pin|password|cvv)\s+(?:abhi\s+)?(?:share|batao|bhejo|do)"
    r"|sms\s+otp\s+\d+\s+to\s+\d+"
    r"|enter\s+your\s+upi\s+pin\s+to\s+(?:accept|receive|claim)"
    r")\b",
    re.IGNORECASE,
)

OFFICIAL_SENDER_RE = re.compile(
    r"\b(?:hdfc|sbi|icici|axis|kotak|rbi|cbi|police|cyber\s*cell|trai|income\s*tax|customs|fedex|bluedart|indiapost|india\s*post|amazon|microsoft|google|aadhaar|uidai)\b",
    re.IGNORECASE,
)
PERSONAL_OR_SUSPICIOUS_SENDER_RE = re.compile(
    r"(?:\+?\d[\d\s\-]{8,}|gmail\.com|yahoo\.com|hotmail\.com|unknown|private|friend|whatsapp|telegram)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class RuleSpec:
    tactic_id: str
    label: str
    severity: SeverityType
    explanation: str
    patterns: tuple[re.Pattern[str], ...]


RULE_SPECS: tuple[RuleSpec, ...] = (
    RuleSpec(
        tactic_id="fear_threat_arrest",
        label="Fear, Arrest Threat, or Account Freeze",
        severity="high",
        explanation="Uses threats of digital arrest, legal warrants, police action, or immediate disconnection to trigger panic.",
        patterns=(
            re.compile(r"\bdigital\s+arrest\b", re.IGNORECASE),
            re.compile(r"\b(?:arrest\s+warrant|immediate\s+arrest|police\s+will\s+arrest|money\s+laundering|illegal\s+(?:parcel|drugs|sim\s+card)|narcotics\s+department)\b", re.IGNORECASE),
            re.compile(r"\b(?:account|sim|mobile\s+number)\s+(?:will\s+be\s+)?(?:blocked|frozen|suspended|disconnected)\b", re.IGNORECASE),
            re.compile(r"\b(?:band\s+ho\s+jayega|pakda\s+gaya\s+hai|legal\s+action\s+against\s+you)\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="authority_impersonation",
        label="Government, Police, or Official Impersonation",
        severity="high",
        explanation="Claims to represent police, CBI, TRAI, RBI, tax authorities, or bank officials to demand obedience.",
        patterns=(
            re.compile(r"\b(?:inspector|officer)\s+[A-Z]?[a-z]+\b|\b(?:mumbai|delhi|cyber)\s*(?:police|crime|cell)\b", re.IGNORECASE),
            re.compile(r"\b(?:cbi|enforcement\s+directorate|rbi\s+verification|trai\s+alert|income\s+tax\s+department|social\s+security\s+administration|microsoft\s+support)\b", re.IGNORECASE),
            re.compile(r"\b(?:police\s+cyber\s+cell\s+se\s+bol\s+raha|bank\s+head\s+office)\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="secrecy_isolation",
        label="Secrecy & Isolation Request",
        severity="high",
        explanation="Tells you not to tell family or friends—a classic manipulation tactic to stop someone from warning you.",
        patterns=(
            re.compile(r"\b(?:do\s+not|don't|dont|never)\s+(?:inform|tell|share\s+with|speak\s+to|call)\s+(?:anyone|anybody|family|friends|my\s+old\s+number)\b", re.IGNORECASE),
            re.compile(r"\b(?:kisi\s+ko\s+mat\s+batana|keep\s+this\s+(?:confidential|secret))\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="stay_on_line",
        label="Pressure to Stay on Call or Camera",
        severity="high",
        explanation="Pressures you to remain on a live call or video stream so you cannot pause or verify independently.",
        patterns=(
            re.compile(r"\b(?:stay\s+on\s+(?:this|the)\s+(?:call|line|skype|video\s+call)|keep\s+(?:your\s+)?camera\s+on|do\s+not\s+(?:hang\s+up|disconnect)|call\s+mat\s+kaatna)\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="install_remote_app",
        label="Remote-Access / Screen-Share App Request",
        severity="high",
        explanation="Asks you to install AnyDesk, TeamViewer, QuickSupport, or RustDesk, which gives scammers full control of your phone or PC.",
        patterns=(
            re.compile(r"\b(?:anydesk|teamviewer|quicksupport|quick\s*support|rustdesk|ultraviewer|screen[- ]?shar(?:e|ing)\s+app)\b", re.IGNORECASE),
            re.compile(r"\b(?:connect\s+remotely|share\s+the\s+\d[- ]*digit\s+id)\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="unusual_payment",
        label="Unusual Payment Demand (Verification Transfer / Gift Card)",
        severity="high",
        explanation="Demands money via 'verification accounts', gift cards, crypto, or UPI transfers that real agencies never use.",
        patterns=(
            re.compile(r"\b(?:rbi|cbi|police|court|govt|government)\s+verification\s+account\b", re.IGNORECASE),
            re.compile(r"\b(?:purchase|buy)\s+(?:a\s+)?gift\s+card\b|\bgift\s+cards?\s+are\s+the\s+only\s+accepted\b", re.IGNORECASE),
            re.compile(r"\b(?:transfer\s+(?:rs\.?|inr|\$)?\s*[\d,]+\s+to|turant\s+verification\s+fee\s+bhejo|send\s+(?:rs\.?|inr)\s*[\d,]+\s+urgently)\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="urgency_deadline",
        label="Artificial Urgency & Short Deadline",
        severity="medium",
        explanation="Creates artificial time pressure (e.g. 'within 2 hours', 'tonight', 'ASAP') so you act before thinking.",
        patterns=(
            re.compile(
                r"\b(?:"
                r"(?:within\s+\d+\s+(?:min(?:ute)?s?|hrs?|hours?)\s+(?:or|to\s+avoid|before))"
                r"|(?:in\s+\d+\s+(?:hrs?|hours?)\s+(?:due\s+to|or))"
                r"|(?:frozen|blocked|suspended|disconnection)\s+tonight(?:\s+at\s+\d+)?"
                r"|(?:pay\s+now|transfer.*)\s+before\s+\d+\s*(?:am|pm)"
                r"|expires?\s+today|expiring\s+today|time\s+is\s+of\s+the\s+essence"
                r"|act\s+quickly|send\s+fast|turant|abhi\s+share\s+karo"
                r"|(?:pay|verify|share|update|click|transfer)\b[^.!?\n]{0,40}\b(?:immediately|urgently|asap)"
                r")\b",
                re.IGNORECASE,
            ),
        ),
    ),
    RuleSpec(
        tactic_id="upfront_fee",
        label="Upfront Processing, Customs, or Deposit Fee",
        severity="medium",
        explanation="Asks for an advance fee, GST, customs duty, or 'refundable deposit' before delivering a prize, loan, job, or parcel.",
        patterns=(
            re.compile(r"\b(?:processing\s+(?:fee|charges?)|refundable\s+deposit|training\s+fee|registration\s+fee|re-?delivery\s+fee|customs?\s+(?:hold|clearance\s+duty)|gst\s+processing\s+fee|pay\s+(?:rs\.?|inr|\$)\s*[\d,]+\s+(?:to\s+claim|upfront|before))\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="too_good_reward",
        label="Unrealistic Reward, Cashback, or Guaranteed Return",
        severity="medium",
        explanation="Promises guaranteed high returns, effortless daily income, or lottery prizes you never entered.",
        patterns=(
            re.compile(r"\b(?:guaranteed\s+\d+%\s+profit|earn\s+(?:rs\.?|inr)\s*[\d,]+\s*(?:/|per\s+)?(?:day|daily|week)|lucky\s+draw|won\s+(?:rs\.?|inr)\s*[\d,]+|without\s+cibil\s+check|high\s+returns\s+for\s+our\s+select\s+clients)\b", re.IGNORECASE),
            re.compile(r"\b(?:received\s+(?:rs\.?|inr)\s*[\d,]+\s+cashback)\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="link_or_download",
        label="Suspicious Action Link or External Domain",
        severity="medium",
        explanation="Pushes a suspicious link or reverse-transaction URL—often on a lookalike or risky domain—to steal logins or money.",
        patterns=(
            re.compile(r"\b(?:click\s+here\s+to\s+(?:reverse|cancel|block|verify|update|claim)|reverse\s+it\s+(?:here|and\s+secure))\b", re.IGNORECASE),
            re.compile(r"https?://[^\s]+|\b[a-z0-9-]+\.(?:xyz|top|click|tk|ml|ga|cf|info|vip|work)\b(?:/[^\s]*)?", re.IGNORECASE),
            re.compile(r"\b[a-z0-9-]+-(?:fraud|kyc|verify|secure|refund|update|pay)\.[a-z]{2,}(?:/[^\s]*)?\b", re.IGNORECASE),
            re.compile(r"\bbit\.ly/\S+|\btinyurl\.com/\S+\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="channel_switch",
        label="Platform / Channel Switch Request",
        severity="low",
        explanation="Asks you to move from a normal platform to Telegram, WhatsApp, or another private number where protections don't apply.",
        patterns=(
            re.compile(r"\b(?:join\s+(?:our\s+)?telegram|contact\s+whatsapp\s+\+?\d|move\s+to\s+telegram|on\s+whatsapp\s+only|reply\s+yes\s+to\s+receive)\b", re.IGNORECASE),
        ),
    ),
    RuleSpec(
        tactic_id="emotional_family_emergency",
        label="Family / Friend Emergency Manipulation",
        severity="high",
        explanation="Claims a loved one is in an accident or hospital on a new number and needs urgent money—common impersonation/AI voice hook.",
        patterns=(
            re.compile(r"\b(?:calling\s+from\s+a\s+friend's\s+number|in\s+hospital\s+after\s+(?:a|an)\s+(?:minor\s+)?accident|phone\s+broke.*need\s+(?:rs\.?|inr)\s*[\d,]+)\b", re.IGNORECASE),
        ),
    ),
)

TRUSTED_OFFICIAL_DOMAINS_RE = re.compile(
    r"https?://(?:[a-z0-9-]+\.)*(?:gov\.in|nic\.in|uidai\.gov\.in|cybercrime\.gov\.in|rbi\.org\.in|hdfcbank\.com|onlinesbi\.sbi|sbi\.co\.in|icicibank\.com|axisbank\.com|kotak\.com|bankofbaroda\.in|amazon\.in|amazon\.com|flipkart\.com|zomato\.com|swiggy\.com|myntra\.com|bluedart\.com|delhivery\.com)\b",
    re.IGNORECASE,
)


@dataclass
class RulesResult:
    tactics: list[TacticMatch]
    matched_phrases: list[str]
    legit_warning_detected: bool
    has_high_severity: bool
    rule_score: float
    inferred_scam_type: str | None


def _find_credential_request_match(text: str) -> str | None:
    """Detect genuine OTP/PIN/credential requests while ignoring protective bank/app warnings."""
    sentences = re.split(r"(?<=[.!?])\s+|\n+", text)
    for sentence in sentences:
        if PROTECTIVE_WARNING_RE.search(sentence):
            continue
        m = CREDENTIAL_REQUEST_RE.search(sentence)
        if m:
            phrase = m.group(0).strip()
            if phrase in text:
                return phrase
    return None


def _check_identity_channel_mismatch(text: str, channel: ChannelType, sender: str | None) -> str | None:
    """Detect when a message claims an official bank/agency identity via a personal number or free email."""
    m_official = OFFICIAL_SENDER_RE.search(text)
    if not m_official:
        return None
    if sender and PERSONAL_OR_SUSPICIOUS_SENDER_RE.search(sender):
        return m_official.group(0)
    if channel in {"whatsapp", "social_media"} and not LEGIT_TRANSACTION_RE.search(text):
        if re.search(r"\b(?:kyc|otp|arrest|warrant|parcel|customs|suspended|blocked|fee|pin)\b", text, re.IGNORECASE):
            return m_official.group(0)
    return None


def analyze_rules(text: str, channel: ChannelType = "whatsapp", sender: str | None = None) -> RulesResult:
    """Run all manipulation-tactic rules against untrusted input text (handling zero-width obfuscation)."""
    scan_text = strip_zero_width(text)
    tactics: list[TacticMatch] = []
    seen_ids: set[str] = set()

    has_protective_warning = bool(PROTECTIVE_WARNING_RE.search(scan_text))
    has_legit_tx = bool(LEGIT_TRANSACTION_RE.search(scan_text))
    has_phishing_action = bool(PHISHING_ACTION_RE.search(scan_text))

    # 1. Special handling for credential_request vs protective warning
    cred_phrase = _find_credential_request_match(scan_text)
    if cred_phrase:
        seen_ids.add("credential_request")
        tactics.append(
            TacticMatch(
                id="credential_request",
                label="OTP, PIN, or Credential Request",
                matched_phrase=cred_phrase if cred_phrase in text else "",
                explanation="Asks you to share, enter, or send an OTP, PIN, password, CVV, or ID details. Legitimate banks and services never ask for these.",
                severity="high",
            )
        )

    # 2. Check all declarative rule specs
    for spec in RULE_SPECS:
        if spec.tactic_id in seen_ids:
            continue
        for pat in spec.patterns:
            m = pat.search(scan_text)
            if not m:
                continue
            phrase = m.group(0).strip()
            if not phrase:
                continue
            if spec.tactic_id == "link_or_download" and TRUSTED_OFFICIAL_DOMAINS_RE.search(phrase):
                continue
            if spec.tactic_id == "urgency_deadline" and has_protective_warning and not has_phishing_action and re.search(
                r"if\s+you\s+did\s+not\s+initiate.*immediately", scan_text, re.IGNORECASE
            ):
                continue
            seen_ids.add(spec.tactic_id)
            tactics.append(
                TacticMatch(
                    id=spec.tactic_id,
                    label=spec.label,
                    matched_phrase=phrase if phrase in text else "",
                    explanation=spec.explanation,
                    severity=spec.severity,
                )
            )
            break

    # 3. Check identity_channel_mismatch
    mismatch_phrase = _check_identity_channel_mismatch(scan_text, channel, sender)
    if mismatch_phrase and "identity_channel_mismatch" not in seen_ids:
        seen_ids.add("identity_channel_mismatch")
        tactics.append(
            TacticMatch(
                id="identity_channel_mismatch",
                label="Official Identity on Unofficial Channel",
                matched_phrase=mismatch_phrase if mismatch_phrase in text else "",
                explanation="Claims to be a bank, government agency, or courier via an unverified personal channel or sender.",
                severity="medium",
            )
        )

    matched_phrases = []
    for t in tactics:
        if t.matched_phrase and t.matched_phrase not in matched_phrases:
            matched_phrases.append(t.matched_phrase)

    legit_warning_detected = (has_protective_warning or has_legit_tx) and len(tactics) == 0 and not has_phishing_action

    severity_weights = {"high": 0.42, "medium": 0.24, "low": 0.12}
    raw_score = sum(severity_weights[t.severity] for t in tactics)
    rule_score = min(1.0, round(raw_score, 4))
    has_high = any(t.severity == "high" for t in tactics)

    inferred_type = _infer_scam_type_from_tactics(seen_ids, scan_text)

    return RulesResult(
        tactics=tactics,
        matched_phrases=matched_phrases,
        legit_warning_detected=legit_warning_detected,
        has_high_severity=has_high,
        rule_score=rule_score,
        inferred_scam_type=inferred_type,
    )


def _infer_scam_type_from_tactics(tactic_ids: set[str], text: str) -> str | None:
    if not tactic_ids:
        return None
    low = text.lower()
    if "fear_threat_arrest" in tactic_ids and any(
        k in low for k in ("police", "cbi", "arrest", "trai", "income tax", "narcotics", "aadhaar", "court")
    ):
        return "authority_digital_arrest"
    if "emotional_family_emergency" in tactic_ids:
        return "parcel_romance_extortion"
    if "install_remote_app" in tactic_ids:
        return "tech_support"
    if "credential_request" in tactic_ids or any(k in low for k in ("kyc", "yono", "hdfc", "sbi", "icici", "bank", "otp", "upi pin")):
        return "kyc_bank"
    if any(k in low for k in ("job", "wfh", "part-time", "liking videos", "salary", "hr team")):
        return "job_offer"
    if any(k in low for k in ("parcel", "courier", "india post", "bluedart", "fedex", "customs", "delivery")):
        return "parcel_romance_extortion"
    if any(k in low for k in ("lottery", "lucky draw", "kbc", "won", "cashback", "prize")):
        return "reward_lottery"
    if any(k in low for k in ("loan", "profit", "stock", "trading", "investment", "cibil", "insurance")):
        return "financial_investment"
    return "general_scam_spam"
