# PAUSE Evaluation & Benchmark Suite

This directory provides a reproducible, leak-free evaluation framework for PAUSE.

## Structure

- `data/benchmark_messages.jsonl` — Structured, 100% synthetic benchmark with explicit provenance, category, language, channel, obfuscation type, and `campaign_group` metadata (zero PII).
- `scripts/build_benchmark.py` — Deterministically generates `data/benchmark_messages.jsonl`.
- `scripts/run_evaluation.py` — Runs offline evaluation separately on:
  1. `evaluation/data/benchmark_messages.jsonl` (curated synthetic edge cases & multilingual)
  2. `data/eval_set.csv` (held-out split of workspace datasets)
  3. Probability calibration comparison (Raw vs. Platt scaling vs. Isotonic regression)
- `reports/benchmark_report.json` — Machine-readable report.
- `reports/benchmark_report.md` — Human-readable report.

## Running the Benchmark

```bash
python3 evaluation/scripts/build_benchmark.py
python3 evaluation/scripts/run_evaluation.py
```

All evaluations run offline (`use_llm=False`, `use_urlhaus=False`) with zero external network calls.
