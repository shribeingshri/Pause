# PAUSE Benchmark & Calibration Report

Generated: `2026-12-07T18:37:22.144043+00:00`

> **Methodological Separation:** Curated synthetic benchmark results (`evaluation/data/benchmark_messages.jsonl`) and held-out workspace dataset results (`data/eval_set.csv`) are reported **separately**. Synthetic cases test edge-case coverage, obfuscation, and multilingual behavior; they do not prove real-world generalization.

## 1. Overall Summary

| Suite | Provenance | Total | Decided | Not Sure | Accuracy | Precision | Scam Recall | F1 | FPR | FNR |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Curated Synthetic Benchmark** | `100% synthetic` | 42 | 33 | 9 | 0.9394 | 0.9167 | 1.0000 | 0.9565 | 0.1818 | 0.0000 |
| **Held-Out Public Split** | `data/eval_set.csv` | 3243 | 3181 | 62 | 0.9934 | 0.9911 | 0.9902 | 0.9907 | 0.0049 | 0.0098 |

## 2. Breakdown by Language (Curated Synthetic Benchmark)

| Language | Total | Decided | Not Sure | Scam Recall | FPR |
|---|---:|---:|---:|---:|---:|
| `bn` | 2 | 0 | 2 | 0.0000 | 0.0000 |
| `en` | 29 | 29 | 0 | 1.0000 | 0.2000 |
| `hi` | 2 | 1 | 1 | 1.0000 | 0.0000 |
| `hi-Latn` | 3 | 3 | 0 | 1.0000 | 0.0000 |
| `mr` | 2 | 0 | 2 | 0.0000 | 0.0000 |
| `ta` | 2 | 0 | 2 | 0.0000 | 0.0000 |
| `te` | 2 | 0 | 2 | 0.0000 | 0.0000 |

## 3. Breakdown by Obfuscation Type (Curated Synthetic Benchmark)

| Obfuscation Type | Total | Decided | Not Sure | Accuracy |
|---|---:|---:|---:|---:|
| `code_switching` | 3 | 3 | 0 | 1.0000 |
| `false_positive_edge_case` | 3 | 3 | 0 | 0.6667 |
| `leetspeak_misspelling` | 1 | 1 | 0 | 1.0000 |
| `lookalike_domain` | 2 | 2 | 0 | 1.0000 |
| `mixed_benign_scam` | 1 | 1 | 0 | 1.0000 |
| `native_script` | 10 | 1 | 9 | 1.0000 |
| `none` | 20 | 20 | 0 | 0.9500 |
| `unicode_zero_width` | 1 | 1 | 0 | 1.0000 |
| `url_shortener` | 1 | 1 | 0 | 1.0000 |

## 4. Probability Calibration (`sms_classifier`: `val.csv` -> `eval_set.csv`)

- Evaluated on **2777** held-out SMS rows (calibration fit strictly on `data/val.csv`).

| Method | Brier Score (lower is better) | ECE 10-bin (lower is better) |
|---|---:|---:|
| Raw `LogisticRegression.predict_proba` | 0.007049 | 0.02264 |
| Platt Scaling (`sigmoid`, `cv='prefit'`) | 0.005714 | 0.003498 |
| Isotonic Regression (`cv='prefit'`) | 0.006016 | 0.001789 |

> **Limitation:** Calibration metrics are measured on the same underlying SMS distribution (val -> eval_set). Because real-world scam campaigns and non-English scripts shift away from training corpora, PAUSE continues to avoid displaying unverified percentage probabilities in consumer UI.
