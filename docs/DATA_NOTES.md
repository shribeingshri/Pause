# PAUSE Dataset Inspection Notes

Generated directly from inspecting the raw files in the workspace. No `.pkl` files were loaded.

## Folder Name Check

- Expected `uci-sms-spam/` is stored locally as `sms+spam+collection/` (`SMSSpamCollection`, tab-separated with no header).
- All other 6 expected directories exist with their expected names.

## Dataset Summary Table

| Dataset | Rows | Unique Texts | Modality | Language | Notes |
|---|---:|---:|---|---|---|
| `scam-dataset/` | 14,000 | 14,000 | SMS & short-text binary classification + multiclass scam category classification | English (Indian financial/government context) | Curated/synthetic multi-class Indian scam & legit SMS/message corpus |
| `india-spam-sms/` | 20,010 | 19,230 | SMS & short-text binary classification (Indian context) | English (Indian SMS patterns: Aadhaar, UPI, bank alerts, local names) | Indian SMS spam/ham dataset (contains ~780 exact duplicates) |
| `ScamShield-IN/` | 8,066 | 578 | SMS binary & scam category enrichment (only 578 labeled rows used) | English (Indian telecom/KYC/UPI/loan messages) | Mixed JSONL: 578 labeled SMS fraud/legit examples + 7,488 unlabeled general instruction/medical rows (filtered out) |
| `hinglish-call-dataset/` | 10,000 | 743 | Model C | Hinglish (Romanized Hindi + English) | Heavily oversampled/templated synthetic call snippets (10,000 rows from 743 unique texts; must deduplicate before splitting) |
| `sms+spam+collection/ (expected uci-sms-spam/ in prompt; actual folder on disk is sms+spam+collection/)` | 5,574 | 5,171 | Model A | English (UK/Singapore SMS) | Real-world classic SMS spam/ham baseline (tab-separated, no header) |
| `scammer-conversation/` | 1,000 | 758 | Model B | English | Synthetic two-party conversation transcripts (758 unique out of 1,000 rows) |
| `scam-dialogue/` | 1,600 | 1,598 | Model B | English | Synthetic multi-turn caller/receiver scam & normal dialogues across 8 scenarios |

## Detailed Findings per Dataset

### `scam-dataset/` (`sentinel_dataset_multiclass.csv`)

- **all_files**: `[".gitattributes", "README.md", "README_rtx2050_training.md", "baseline_predictions_sample.csv", "kaggle_train_distilbert.ipynb", "predict_scam.py", "preprocess_dataset.py", "scam_classifier_baseline.pkl", "sentinel_dataset_multiclass.csv", "sentinel_dataset_multiclass_clean.csv", "sentinel_preprocessed_clean.csv", "train_distilbert_rtx2050.py", "train_scam_classifier.py"]`
- **notes**: `Contains scam_classifier_baseline.pkl which is NEVER loaded for security.`
- **rows**: `14000`
- **unique_texts**: `14000`
- **columns**: `["id", "text", "label", "category", "category_name"]`
- **nulls**: `{"id": 0, "text": 0, "label": 0, "category": 0, "category_name": 0}`
- **label_counts**: `{"1": 8400, "0": 5600}`
- **category_counts**: `{"legit": 5600, "financial_fraud": 3080, "government_impersonation": 2905, "bank_phishing": 1875, "romance_parcel_sextortion": 540}`
- **languages**: `English (Indian financial/government context)`
- **nature**: `Curated/synthetic multi-class Indian scam & legit SMS/message corpus`
- **intended_use**: `SMS & short-text binary classification + multiclass scam category classification`

### `india-spam-sms/` (`data/train-00000-of-00001.parquet`)

- **rows**: `20010`
- **unique_texts**: `19230`
- **columns**: `["text", "label"]`
- **nulls**: `{"text": 0, "label": 0}`
- **label_counts**: `{"0": 14059, "1": 5951}`
- **languages**: `English (Indian SMS patterns: Aadhaar, UPI, bank alerts, local names)`
- **nature**: `Indian SMS spam/ham dataset (contains ~780 exact duplicates)`
- **intended_use**: `SMS & short-text binary classification (Indian context)`

### `ScamShield-IN/` (`data/train_0.jsonl`)

- **rows**: `8066`
- **valid_labeled_rows**: `578`
- **unlabeled_or_null_message_rows**: `7488`
- **unique_valid_messages**: `578`
- **columns**: `["message", "explanation", "enhanced_prompt", "enhanced_completion", "fraud_type", "label"]`
- **nulls**: `{"message": 1301, "explanation": 0, "enhanced_prompt": 0, "enhanced_completion": 0, "fraud_type": 7937, "label": 7488}`
- **label_counts_valid**: `{"legit": 449, "fraud": 129}`
- **fraud_type_counts**: `{"Generic Promo Fraud": 67, "KYC Scam": 11, "OTP Phishing": 8, "UPI Request Scam": 8, "Lottery/Prize Scam": 7, "Investment Scam": 7, "Fake Police/Court Notice": 7, "Loan Scam": 5, "Insurance Scam": 5, "Job Scam": 4}`
- **languages**: `English (Indian telecom/KYC/UPI/loan messages)`
- **nature**: `Mixed JSONL: 578 labeled SMS fraud/legit examples + 7,488 unlabeled general instruction/medical rows (filtered out)`
- **intended_use**: `SMS binary & scam category enrichment (only 578 labeled rows used)`

### `hinglish-call-dataset/` (`India_Cyber_Scam_Hinglish_Dataset.csv`)

- **rows**: `10000`
- **unique_texts**: `743`
- **columns**: `["text", "label", "scam_category", "caller_type", "audio_duration", "urgency_level", "contains_blackmail", "language_style"]`
- **nulls**: `{"text": 0, "label": 0, "scam_category": 0, "caller_type": 0, "audio_duration": 0, "urgency_level": 0, "contains_blackmail": 0, "language_style": 0}`
- **label_counts**: `{"0": 5000, "1": 5000}`
- **scam_category_counts**: `{"none": 5000, "police_digital_arrest": 1776, "police_blackmail": 1460, "bank_kyc": 718, "amazon": 273, "aadhaar": 260, "lottery": 259, "relative": 254}`
- **languages**: `Hinglish (Romanized Hindi + English)`
- **nature**: `Heavily oversampled/templated synthetic call snippets (10,000 rows from 743 unique texts; must deduplicate before splitting)`
- **intended_use**: `Model C — Hinglish call transcript classifier (trained strictly on deduplicated unique texts)`

### `sms+spam+collection/ (expected uci-sms-spam/ in prompt; actual folder on disk is sms+spam+collection/)` (`SMSSpamCollection`)

- **rows**: `5574`
- **unique_texts**: `5171`
- **columns**: `["label (implicit tab col 0)", "text (implicit tab col 1)"]`
- **nulls**: `{"label": 0, "text": 0}`
- **label_counts**: `{"ham": 4827, "spam": 747}`
- **languages**: `English (UK/Singapore SMS)`
- **nature**: `Real-world classic SMS spam/ham baseline (tab-separated, no header)`
- **intended_use**: `Model A — SMS & short-text binary classification baseline`

### `scammer-conversation/` (`gen_conver_noIdentifier_1000.csv`)

- **rows**: `1000`
- **unique_texts**: `758`
- **columns**: `["conversation", "label"]`
- **nulls**: `{"conversation": 0, "label": 0}`
- **label_counts**: `{"1": 524, "0": 476}`
- **languages**: `English`
- **nature**: `Synthetic two-party conversation transcripts (758 unique out of 1,000 rows)`
- **intended_use**: `Model B — Multi-turn conversation classifier`

### `scam-dialogue/` (`scam-dialogue_all.csv`)

- **rows**: `1600`
- **unique_texts**: `1598`
- **columns**: `["dialogue", "type", "label"]`
- **nulls**: `{"dialogue": 0, "type": 0, "label": 0}`
- **label_counts**: `{"1": 800, "0": 800}`
- **type_counts**: `{"ssn": 200, "refund": 200, "support": 200, "reward": 200, "delivery": 200, "insurance": 200, "telemarketing": 200, "wrong": 200}`
- **languages**: `English`
- **nature**: `Synthetic multi-turn caller/receiver scam & normal dialogues across 8 scenarios`
- **intended_use**: `Model B — Multi-turn conversation classifier`

## Cross-Dataset Exact Normalized Overlap

- **scam-dataset <-> india-spam-sms**: 0 overlapping texts
- **scam-dataset <-> sms+spam+collection**: 0 overlapping texts
- **scam-dataset <-> ScamShield-IN**: 0 overlapping texts
- **india-spam-sms <-> sms+spam+collection**: 0 overlapping texts
- **india-spam-sms <-> ScamShield-IN**: 0 overlapping texts
- **sms+spam+collection <-> ScamShield-IN**: 0 overlapping texts

## Key Data Engineering Decisions

1. **Filter `ScamShield-IN`**: Drop the 7,488 rows where `label` is `None` or `message` is null; retain only the 578 verified `legit`/`fraud` SMS rows.
2. **Deduplicate `hinglish-call-dataset` before splitting**: It has 10,000 rows derived from only 743 unique texts; splitting before deduplication would cause severe train/test leakage.
3. **Group split by normalized text (`norm_key`)**: All splits (70% train / 15% val / 15% eval) are grouped by normalized text (lowercased, URLs/digits/punctuation stripped) within each modality so exact and near-duplicates never span train and eval.
4. **Separate models per modality**: Train Model A (`sms_classifier` + `sms_category_classifier`) on SMS/short messages, Model B (`conversation_classifier`) on multi-turn dialogues, and Model C (`call_classifier`) on deduplicated Hinglish call transcripts.
5. **Security**: Treat all dataset text as untrusted data; ignore `scam-dataset/scam_classifier_baseline.pkl`.
