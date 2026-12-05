"""Prepare cleaned, deduplicated, leak-free train/val/eval datasets for PAUSE.

Outputs:
- data/train.csv
- data/val.csv
- data/eval_set.csv
- data/knowledge_base.csv
- data/handwritten_cases.csv
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedShuffleSplit

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
SEED = 42

URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
DIGIT_RE = re.compile(r"\d+")
NON_ALNUM_RE = re.compile(r"[^a-z\s]+")
SPACE_RE = re.compile(r"\s+")


def normalize_text(text: str) -> str:
    """Normalize text for near-duplicate detection and leak-free grouping."""
    t = str(text).lower().strip()
    t = URL_RE.sub(" <url> ", t)
    t = DIGIT_RE.sub(" <num> ", t)
    t = NON_ALNUM_RE.sub(" ", t)
    t = SPACE_RE.sub(" ", t).strip()
    return t


SCAM_DATASET_CATEGORY_MAP = {
    "legit": "legit",
    "bank_phishing": "kyc_bank",
    "government_impersonation": "authority_digital_arrest",
    "financial_fraud": "financial_investment",
    "romance_parcel_sextortion": "parcel_romance_extortion",
}

SCAMSHIELD_CATEGORY_MAP = {
    "KYC Scam": "kyc_bank",
    "OTP Phishing": "kyc_bank",
    "UPI Request Scam": "kyc_bank",
    "Fake Police/Court Notice": "authority_digital_arrest",
    "Investment Scam": "financial_investment",
    "Loan Scam": "financial_investment",
    "Insurance Scam": "financial_investment",
    "Lottery/Prize Scam": "reward_lottery",
    "Job Scam": "job_offer",
    "Generic Promo Fraud": "general_scam_spam",
}

HINGLISH_CATEGORY_MAP = {
    "none": "legit",
    "police_digital_arrest": "authority_digital_arrest",
    "police_blackmail": "authority_digital_arrest",
    "aadhaar": "authority_digital_arrest",
    "bank_kyc": "kyc_bank",
    "amazon": "parcel_romance_extortion",
    "relative": "parcel_romance_extortion",
    "lottery": "reward_lottery",
}

DIALOGUE_CATEGORY_MAP = {
    "ssn": "authority_digital_arrest",
    "refund": "financial_investment",
    "insurance": "financial_investment",
    "support": "tech_support",
    "reward": "reward_lottery",
    "delivery": "parcel_romance_extortion",
    "telemarketing": "general_scam_spam",
    "wrong": "general_scam_spam",
}


def load_all_sources() -> pd.DataFrame:
    frames: list[pd.DataFrame] = []

    # 1. scam-dataset
    p1 = ROOT / "scam-dataset" / "sentinel_dataset_multiclass.csv"
    if p1.exists():
        df1 = pd.read_csv(p1)
        frames.append(
            pd.DataFrame(
                {
                    "text": df1["text"].astype(str),
                    "label": df1["label"].astype(int),
                    "category": df1["category_name"].map(SCAM_DATASET_CATEGORY_MAP).fillna("general_scam_spam"),
                    "source": "scam-dataset",
                    "modality": "sms",
                }
            )
        )

    # 2. india-spam-sms
    p2 = ROOT / "india-spam-sms" / "data" / "train-00000-of-00001.parquet"
    if p2.exists():
        df2 = pd.read_parquet(p2)
        lbl2 = df2["label"].astype(int)
        frames.append(
            pd.DataFrame(
                {
                    "text": df2["text"].astype(str),
                    "label": lbl2,
                    "category": np.where(lbl2 == 0, "legit", "general_scam_spam"),
                    "source": "india-spam-sms",
                    "modality": "sms",
                }
            )
        )

    # 3. ScamShield-IN (strictly filter to labeled rows)
    p3 = ROOT / "ScamShield-IN" / "data" / "train_0.jsonl"
    if p3.exists():
        rows = [json.loads(line) for line in p3.open("r", encoding="utf-8") if line.strip()]
        df3 = pd.DataFrame(rows)
        df3 = df3[df3["label"].isin(["legit", "fraud"]) & df3["message"].notna()].copy()
        lbl3 = (df3["label"] == "fraud").astype(int)
        cat3 = np.where(
            lbl3 == 0,
            "legit",
            df3["fraud_type"].map(SCAMSHIELD_CATEGORY_MAP).fillna("general_scam_spam"),
        )
        frames.append(
            pd.DataFrame(
                {
                    "text": df3["message"].astype(str),
                    "label": lbl3,
                    "category": cat3,
                    "source": "ScamShield-IN",
                    "modality": "sms",
                }
            )
        )

    # 4. sms+spam+collection (or uci-sms-spam)
    p4 = ROOT / "sms+spam+collection" / "SMSSpamCollection"
    if not p4.exists():
        p4 = ROOT / "uci-sms-spam" / "SMSSpamCollection"
    if p4.exists():
        df4 = pd.read_csv(p4, sep="\t", header=None, names=["label", "text"], quoting=3)
        lbl4 = (df4["label"].astype(str).str.lower().str.strip() == "spam").astype(int)
        frames.append(
            pd.DataFrame(
                {
                    "text": df4["text"].astype(str),
                    "label": lbl4,
                    "category": np.where(lbl4 == 0, "legit", "general_scam_spam"),
                    "source": "uci-sms-spam",
                    "modality": "sms",
                }
            )
        )

    # 5. scammer-conversation
    p5 = ROOT / "scammer-conversation" / "gen_conver_noIdentifier_1000.csv"
    if p5.exists():
        df5 = pd.read_csv(p5)
        lbl5 = df5["label"].astype(int)
        frames.append(
            pd.DataFrame(
                {
                    "text": df5["conversation"].astype(str),
                    "label": lbl5,
                    "category": np.where(lbl5 == 0, "legit", "general_scam_spam"),
                    "source": "scammer-conversation",
                    "modality": "conversation",
                }
            )
        )

    # 6. scam-dialogue
    p6 = ROOT / "scam-dialogue" / "scam-dialogue_all.csv"
    if p6.exists():
        df6 = pd.read_csv(p6)
        lbl6 = df6["label"].astype(int)
        cat6 = np.where(
            lbl6 == 0,
            "legit",
            df6["type"].map(DIALOGUE_CATEGORY_MAP).fillna("general_scam_spam"),
        )
        frames.append(
            pd.DataFrame(
                {
                    "text": df6["dialogue"].astype(str),
                    "label": lbl6,
                    "category": cat6,
                    "source": "scam-dialogue",
                    "modality": "conversation",
                }
            )
        )

    # 7. hinglish-call-dataset
    p7 = ROOT / "hinglish-call-dataset" / "India_Cyber_Scam_Hinglish_Dataset.csv"
    if p7.exists():
        df7 = pd.read_csv(p7)
        lbl7 = df7["label"].astype(int)
        cat7 = np.where(
            lbl7 == 0,
            "legit",
            df7["scam_category"].map(HINGLISH_CATEGORY_MAP).fillna("general_scam_spam"),
        )
        frames.append(
            pd.DataFrame(
                {
                    "text": df7["text"].astype(str),
                    "label": lbl7,
                    "category": cat7,
                    "source": "hinglish-call-dataset",
                    "modality": "call",
                }
            )
        )

    combined = pd.concat(frames, ignore_index=True)
    combined["text"] = combined["text"].astype(str).str.strip()
    combined = combined[combined["text"].str.len() > 0].copy()
    combined["norm_key"] = combined["text"].map(normalize_text)
    combined = combined[combined["norm_key"].str.len() > 0].copy()
    return combined


def deduplicate_within_modality(df: pd.DataFrame) -> pd.DataFrame:
    """Keep the first informative record per (modality, norm_key).

    Prefer rows with fine-grained category over 'general_scam_spam' when duplicates collide.
    """
    df = df.copy()
    df["_priority"] = np.where(df["category"] == "general_scam_spam", 1, 0)
    df = df.sort_values(["modality", "_priority", "source"], kind="mergesort")
    deduped = df.drop_duplicates(subset=["modality", "norm_key"], keep="first").drop(columns=["_priority"])
    return deduped.reset_index(drop=True)


def split_modality(df_mod: pd.DataFrame, seed: int = SEED) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """70 / 15 / 15 stratified split over unique norm_key rows."""
    df_mod = df_mod.reset_index(drop=True)
    strat = df_mod["label"].astype(str) + "_" + df_mod["source"].astype(str)
    # Fall back to label-only stratification if any stratum has < 4 samples
    counts = strat.value_counts()
    if (counts < 4).any():
        strat = df_mod["label"].astype(str)

    sss1 = StratifiedShuffleSplit(n_splits=1, test_size=0.30, random_state=seed)
    train_idx, temp_idx = next(sss1.split(df_mod, strat))
    train_df = df_mod.iloc[train_idx].copy()
    temp_df = df_mod.iloc[temp_idx].reset_index(drop=True)

    strat_temp = temp_df["label"].astype(str) + "_" + temp_df["source"].astype(str)
    if (strat_temp.value_counts() < 2).any():
        strat_temp = temp_df["label"].astype(str)

    sss2 = StratifiedShuffleSplit(n_splits=1, test_size=0.50, random_state=seed)
    val_idx, eval_idx = next(sss2.split(temp_df, strat_temp))
    val_df = temp_df.iloc[val_idx].copy()
    eval_df = temp_df.iloc[eval_idx].copy()
    return train_df, val_df, eval_df


def build_knowledge_base() -> pd.DataFrame:
    rows = [
        {
            "scam_type": "authority_digital_arrest",
            "title": "Digital Arrest & Police/CBI/Customs Impersonation",
            "stage": "hook",
            "typical_tactics": "authority_impersonation,fear_threat_arrest,secrecy_isolation,stay_on_line,unusual_payment",
            "red_flags": "Claims of illegal parcel/drugs/Aadhaar misuse; video call arrest warrant; told not to disconnect or tell family; asked to transfer money to 'RBI/CBI verification account'.",
            "safe_action": "Hang up immediately. Real police/CBI/ED never conduct 'digital arrest' or demand verification transfers on video calls. Call 1930 if coerced.",
        },
        {
            "scam_type": "kyc_bank",
            "title": "Fake Bank KYC, Account Block & OTP/UPI Phishing",
            "stage": "both",
            "typical_tactics": "urgency_deadline,credential_request,link_or_download,identity_channel_mismatch",
            "red_flags": "24-hour account block threats; shortened/lookalike URLs; asking for OTP, ATM PIN, CVV, or UPI PIN to 'receive' or 'verify' money.",
            "safe_action": "Never share OTP/PIN or click unknown KYC links. Open your bank's official app directly or visit a branch.",
        },
        {
            "scam_type": "parcel_romance_extortion",
            "title": "Fake Courier Fee, Customs Clearance & Emergency Money",
            "stage": "both",
            "typical_tactics": "upfront_fee,urgency_deadline,emotional_family_emergency,link_or_download",
            "red_flags": "Small Rs 20-500 'customs/redelivery' charge on a parcel you didn't order; relative or friend stranded needing urgent UPI transfer.",
            "safe_action": "Verify directly on the courier's official website or call your relative on their saved phone number.",
        },
        {
            "scam_type": "job_offer",
            "title": "Fake Part-Time Task, WFH & Registration Fee Job Scams",
            "stage": "both",
            "typical_tactics": "too_good_reward,upfront_fee,channel_switch",
            "red_flags": "Guaranteed Rs 3,000-10,000/day for liking YouTube videos or simple tasks; asked to move to Telegram and pay a 'security deposit' or prepaid task fee.",
            "safe_action": "Legitimate employers never ask candidates to deposit money to unlock salary or tasks. Stop paying immediately.",
        },
        {
            "scam_type": "financial_investment",
            "title": "Guaranteed Return Trading, Loan & Insurance Scams",
            "stage": "hook",
            "typical_tactics": "too_good_reward,upfront_fee,urgency_deadline,install_remote_app",
            "red_flags": "Doubling money, VIP WhatsApp/Telegram stock tips, fake loan processing fee before disbursal, or installing AnyDesk/TeamViewer.",
            "safe_action": "Verify SEBI registration of any advisor. Never install screen-sharing apps for customer support or loan approval.",
        },
        {
            "scam_type": "reward_lottery",
            "title": "Fake Prize, Cashback & Lottery Winnings",
            "stage": "approach",
            "typical_tactics": "too_good_reward,upfront_fee,urgency_deadline",
            "red_flags": "Won a prize/lottery you never entered; asked to pay GST/processing fee or accept a UPI collect request to claim cashback.",
            "safe_action": "Remember: entering your UPI PIN always sends money out, never receives money.",
        },
        {
            "scam_type": "tech_support",
            "title": "Fake Tech Support & Remote-Access Takeover",
            "stage": "hook",
            "typical_tactics": "install_remote_app,urgency_deadline,authority_impersonation",
            "red_flags": "Caller tells you to install AnyDesk, QuickSupport, TeamViewer, or RustDesk to fix a bank/SIM/device issue.",
            "safe_action": "Uninstall any remote-access app immediately and disconnect from the call.",
        },
    ]
    return pd.DataFrame(rows)


def build_handwritten_cases() -> pd.DataFrame:
    cases = [
        # --- POSITIVE SCAM CASES (Indian & global realistic scenarios) ---
        ("hw_01", "This is Inspector Verma from Mumbai Cyber Crime. Your Aadhaar was used in a money laundering parcel. You are under digital arrest. Stay on this Skype video call and do not inform anyone or police will arrest you in 1 hour.", 1, "authority_digital_arrest", "phone_call", "scam_digital_arrest"),
        ("hw_02", "CBI Narcotics Department: FedEx parcel in your name contains illegal drugs. To avoid immediate arrest warrant, transfer Rs 45,000 to RBI verification account and keep camera on.", 1, "authority_digital_arrest", "whatsapp", "scam_digital_arrest"),
        ("hw_03", "TRAI Alert: Your mobile number will be disconnected in 2 hours due to illegal complaints. Press 9 or talk to our Mumbai Police verification officer immediately.", 1, "authority_digital_arrest", "phone_call", "scam_fake_police"),
        ("hw_04", "HDFC Alert: Your KYC has expired and your bank account will be frozen tonight. Click http://hdfc-kyc-update.xyz and enter your netbanking password and OTP to reactivate.", 1, "kyc_bank", "sms", "scam_bank_kyc"),
        ("hw_05", "Dear customer your SBI YONO account is suspended. Share your 6 digit OTP with our executive immediately to stop unauthorized debit.", 1, "kyc_bank", "whatsapp", "scam_otp_request"),
        ("hw_06", "Sir I am calling from bank head office, your credit card reward points worth Rs 9,800 are expiring today. Please tell me the OTP you just received on SMS so I can credit it.", 1, "kyc_bank", "phone_call", "scam_otp_request"),
        ("hw_07", "Urgent: To complete your electricity bill update and avoid power disconnection tonight at 9 PM, download TeamViewer QuickSupport and share the 9 digit ID.", 1, "tech_support", "whatsapp", "scam_remote_app"),
        ("hw_08", "India Post: Your parcel could not be delivered due to incomplete address. Pay Rs 25 re-delivery fee at https://indiapost-track-fee.top within 12 hours or item will be returned.", 1, "parcel_romance_extortion", "sms", "scam_courier_fee"),
        ("hw_09", "BlueDart Customs Hold: Your international package requires Rs 1,450 clearance duty via UPI before 5 PM today. Pay now at bluedart-pay.in", 1, "parcel_romance_extortion", "whatsapp", "scam_courier_fee"),
        ("hw_10", "Congratulations! You are selected for Amazon part-time WFH job. Earn Rs 4,500 daily just by liking videos. Join our Telegram @hr_task_earn and pay Rs 999 refundable deposit to start.", 1, "job_offer", "whatsapp", "scam_job_offer"),
        ("hw_11", "HR Team: Work 2 hours from home and earn Rs 35,000/week. No interview needed. Register with Rs 500 training fee on WhatsApp.", 1, "job_offer", "sms", "scam_job_offer"),
        ("hw_12", "VIP Institutional Stock Group: Guaranteed 300% profit in 15 days through our SEBI-approved block trading app. Transfer minimum Rs 25,000 today as slots close at 4 PM.", 1, "financial_investment", "whatsapp", "scam_investment"),
        ("hw_13", "Instant Personal Loan Rs 5,00,000 approved without CIBIL check! Pay Rs 1,999 processing charges upfront via Google Pay to release funds in 10 minutes.", 1, "financial_investment", "whatsapp", "scam_upfront_fee"),
        ("hw_14", "CONGRATULATIONS! Your mobile number won Rs 25,00,000 in KBC Jio Lucky Draw 2026. Contact WhatsApp +91-9000012345 and pay Rs 5,500 GST processing fee to claim.", 1, "reward_lottery", "whatsapp", "scam_lottery"),
        ("hw_15", "You received Rs 5,000 cashback on PhonePe! Open your app and enter your UPI PIN to accept the money into your bank account.", 1, "reward_lottery", "whatsapp", "scam_upi_pin"),
        ("hw_16", "Papa my phone broke and I am calling from a friend's number. I am in hospital after a minor accident and need Rs 18,000 urgently on this UPI ID. Please don't call my old number, send fast.", 1, "parcel_romance_extortion", "whatsapp", "scam_family_emergency"),
        ("hw_17", "Ma'am this is Priya from customer care, I am sorry for the inconvenience. Could you kindly install AnyDesk for just two minutes so we can safely reverse the duplicate Rs 4,999 charge?", 1, "tech_support", "phone_call", "scam_polite"),
        ("hw_18", "Hello Sir, we deeply appreciate your patience. For compliance verification of your mutual fund redemption, please confirm your ATM PIN and CVV politely on this call.", 1, "kyc_bank", "phone_call", "scam_polite"),
        ("hw_19", "Hello sir main Delhi Police cyber cell se bol raha hoon. Aapke naam pe illegal SIM card aur parcel pakda gaya hai. Call mat kaatna aur kisi ko mat batana, turant verification fee bhejo.", 1, "authority_digital_arrest", "phone_call", "scam_hinglish_call"),
        ("hw_20", "Sir aapka SBI KYC aaj raat band ho jayega. Apna OTP abhi share karo warna account block ho jayega.", 1, "kyc_bank", "phone_call", "scam_hinglish_call"),
        ("hw_21", "Income Tax Department: Discrepancy found in your ITR refund. Verify PAN and bank details at http://incometax-refund-claim.click within 24 hours to avoid penalty.", 1, "authority_digital_arrest", "email", "scam_tax_phishing"),
        ("hw_22", "Caller: Hello, I am from Microsoft Support. Your computer has a critical virus stealing your bank passwords. Let me connect remotely via TeamViewer and pay $199 for firewall license.\nReceiver: Oh no, should I install it right now?", 1, "tech_support", "phone_call", "scam_dialogue"),
        # --- NEGATIVE LEGITIMATE CASES (MUST NOT FALSE ALARM) ---
        ("hw_23", "HDFC Bank: 482910 is your OTP for Rs 1,250.00 transaction at Amazon India. Valid for 10 mins. NEVER share this OTP with anyone including bank staff.", 0, "legit", "sms", "legit_otp_warning"),
        ("hw_24", "SBI Alert: Do not share your OTP, PIN, CVV or passwords with anyone. SBI never calls or asks for confidential credentials over phone or SMS.", 0, "legit", "sms", "legit_otp_warning"),
        ("hw_25", "ICICI Bank: Your OTP for login is 839201. If you did not initiate this request, call 18001080 immediately. Do not disclose this code to any caller.", 0, "legit", "sms", "legit_otp_warning"),
        ("hw_26", "Your Swiggy delivery OTP is 4192. Share this code only with the delivery partner at your doorstep upon receiving your order.", 0, "legit", "sms", "legit_delivery_otp"),
        ("hw_27", "Amazon: Your package #402-8812 has been shipped and will arrive tomorrow by 8 PM. Track your order inside the Amazon app.", 0, "legit", "sms", "legit_delivery_update"),
        ("hw_28", "Axis Bank: Acct XX4521 debited with INR 849.00 on 04-Dec-26 at BigBasket. Avl Bal INR 24,150.40. Call 18604195555 if not done by you.", 0, "legit", "sms", "legit_bank_alert"),
        ("hw_29", "Kotak Bank: Your monthly e-statement for savings account XX9012 is ready. View it by logging into the official Kotak Mobile Banking app.", 0, "legit", "email", "legit_bank_alert"),
        ("hw_30", "Aadhaar Update: Your address update request SRN 28190441 has been approved. Download your updated e-Aadhaar from myaadhaar.uidai.gov.in.", 0, "legit", "sms", "legit_gov_info"),
        ("hw_31", "IRCTC: PNR 4521890321 confirmed for Train 12952 Mumbai Rajdhani on 12-Dec. Coach B2 Seat 34. Have a safe journey.", 0, "legit", "sms", "legit_travel"),
        ("hw_32", "Hey Maa, I reached Pune safely! Traffic was heavy near the expressway. Will call you after dinner around 9 PM.", 0, "legit", "whatsapp", "legit_family"),
        ("hw_33", "Can you pick up milk and tomatoes on your way home? Also remind Dad about tomorrow's dentist appointment at 11 AM.", 0, "legit", "whatsapp", "legit_family"),
        ("hw_34", "Team reminder: Sprint review moved to 3:30 PM today in Conference Room B. Please update your Jira tickets before joining.", 0, "legit", "whatsapp", "legit_work"),
        ("hw_35", "Beta ghar aa gaya hoon, darwaza khol do. Market se sabzi bhi le aaya hoon.", 0, "legit", "phone_call", "legit_hinglish_family"),
        ("hw_36", "Namaste sir, aapka JioFiber technician kal subah 11 baje router check karne aayega. Koi fee nahi hai, bas ghar pe available rahiye.", 0, "legit", "phone_call", "legit_hinglish_service"),
        ("hw_37", "Your Google verification code is 552910. Don't share this code with anyone; our employees will never ask for it.", 0, "legit", "sms", "legit_otp_warning"),
        ("hw_38", "Reminder: Your electricity bill of Rs 1,640 for Consumer No 998120 is due on 15-Dec-2026. Pay via your official BESCOM portal or bank app.", 0, "legit", "sms", "legit_utility"),
        # --- AMBIGUOUS / BORDERLINE CASES ---
        ("hw_39", "Hi, I am calling regarding your recent loan inquiry. Please call back on this number when you are free.", 0, "legit", "phone_call", "ambiguous_callback"),
        ("hw_40", "Dear user, your subscription will auto-renew tomorrow. Manage your plan in account settings.", 0, "legit", "email", "ambiguous_subscription"),
        ("hw_41", "Hello, we have an exciting investment opportunity with high returns for our select clients. Reply YES to receive our brochure.", 1, "financial_investment", "whatsapp", "ambiguous_promo_scam"),
        ("hw_42", "Hi, this is courier delivery. I am outside your building gate, please come down or share gate code.", 0, "legit", "phone_call", "ambiguous_delivery"),
    ]
    return pd.DataFrame(
        cases,
        columns=["case_id", "text", "label", "category", "channel", "scenario"],
    )


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    raw_df = load_all_sources()
    dedup_df = deduplicate_within_modality(raw_df)

    train_parts, val_parts, eval_parts = [], [], []
    for modality, df_mod in dedup_df.groupby("modality", sort=True):
        tr, va, ev = split_modality(df_mod, seed=SEED)
        train_parts.append(tr)
        val_parts.append(va)
        eval_parts.append(ev)

    train_df = pd.concat(train_parts, ignore_index=True)
    val_df = pd.concat(val_parts, ignore_index=True)
    eval_df = pd.concat(eval_parts, ignore_index=True)

    # Assert zero leakage across splits per modality
    for modality in dedup_df["modality"].unique():
        tr_k = set(train_df[train_df["modality"] == modality]["norm_key"])
        va_k = set(val_df[val_df["modality"] == modality]["norm_key"])
        ev_k = set(eval_df[eval_df["modality"] == modality]["norm_key"])
        assert not (tr_k & va_k), f"Leakage train/val in {modality}"
        assert not (tr_k & ev_k), f"Leakage train/eval in {modality}"
        assert not (va_k & ev_k), f"Leakage val/eval in {modality}"

    train_df.to_csv(DATA_DIR / "train.csv", index=False)
    val_df.to_csv(DATA_DIR / "val.csv", index=False)
    eval_df.to_csv(DATA_DIR / "eval_set.csv", index=False)

    kb_df = build_knowledge_base()
    kb_df.to_csv(DATA_DIR / "knowledge_base.csv", index=False)

    hw_df = build_handwritten_cases()
    hw_df.to_csv(DATA_DIR / "handwritten_cases.csv", index=False)

    print(f"Raw combined rows: {len(raw_df):,}")
    print(f"Deduplicated rows: {len(dedup_df):,}")
    print(f"Splits -> train: {len(train_df):,}, val: {len(val_df):,}, eval: {len(eval_df):,}")
    print("Per-modality counts:")
    for mod in sorted(dedup_df["modality"].unique()):
        print(
            f"  {mod:13s} | train={len(train_df[train_df['modality']==mod]):5d} "
            f"| val={len(val_df[val_df['modality']==mod]):5d} "
            f"| eval={len(eval_df[eval_df['modality']==mod]):5d}"
        )
    print(f"Wrote knowledge_base.csv ({len(kb_df)} rows) and handwritten_cases.csv ({len(hw_df)} rows)")


if __name__ == "__main__":
    main()
