# Evaluation

Everything on the Eval Lab screen is produced by `npm run eval` (writes `evaluation/results/evaluation.json`) and `npm run fuzz` (writes `fuzz.json` and `evaluation/fixtures/evasions.json`). External ledger checks run via `npm run eval:external` or interactively inside **Ledger Lab**.

* **Seeds:** test seeds 101–110, 4 h of simulated traffic each (after a 60 min warm-up), attack probability 2% per 45 s step. Dev/smoke seeds 1–5 were used only to choose `fusion.min_gdi`; **no test seed was used for tuning**.
* **Metrics:** hub recall (attack detected if any hub account is flagged), account precision/recall/F1 over all ring accounts, alerts/hour, lead time (first fan-in edge → first alert on a hub, resolution = one cycle), pre-cash-out catch rate.
* **Statistics:** 95% percentile bootstrap CI over seeds; paired sign-flip permutation tests on per-seed F1.
* **Baselines (budget-matched top 5% per scale, union):** default rule, tuned single-feature rule (**ORACLE**: tuned on test seeds; and leave-one-seed-out), Isolation Forest with/without structural features, gradient boosting on labels and GraphSAGE-lite (both leave-one-seed-out; upper references).

## Last run (10 seeds — simulator benchmark)
| Method | Hub recall | F1 |
|---|---|---|
| FraudGraph full (with cascade) | 100% | 0.84 |
| FraudGraph Layer 1+2 only | 100% | 0.09 |
| Default rule | 100% | 0.09 |
| Tuned rule (oracle) | 100% | 0.08 |
| Isolation Forest (core / structural) | 100% | 0.06 / 0.08 |
| GraphSAGE-lite (LOSO) | 100% | 0.12 |
| Gradient boosting on labels (LOSO) | 100% | 0.08 |

* Lead time: median ≈ 1.0 min (IQR 0.7–1.4); 100% of attacks flagged before fan-out completed.
* Adversarial suite (5 trials per cell): the 8-feature spec set scores 0/5 on `straddle_60`, `diluted_hub`, `minimal_ring`; the default full set detects 5/5 on all nine attack types.
* Cross-bank hashed sharing: F1 0.53 isolated → 0.80 shared (pooled upper bound 0.81).
* Fuzzer (widened ranges): ~10% evasion overall; evasion regions and fixtures are in the Lab.

## External CSV & Multi-Schema Adapters (`src/engine/adapters.ts`)
Bundled schema-matched benchmark extracts (`evaluation/datasets/*.csv`) plus drag-and-drop CSV upload support:
* **IBM AML (`HI-Small` schema):** detects scatter-gather laundering ring (`precision 1.00`, `hubRecall 0.50` centrally; two-bank HMAC consortium relay recovers 9 cross-bank mules, lifting two-bank F1 from `0.38 → 0.64`).
* **PaySim schema:** auto-excludes `M*` merchants (`20` merchants excluded), catches `TRANSFER → CASH_OUT` ring (`precision 1.00`, `recall 1.00`, `F1 1.00`).
* **Ethereum Phishing (`XBlock` schema):** detects collector-drain phishing hub (`precision 1.00`, `recall 1.00`, `F1 1.00`).
* **UPI Structuring & Cross-Bank schema:** detects sub-₹10,000 structuring ring while excluding kirana merchants (`precision 1.00`, `recall 1.00`, `F1 1.00`).

Full multi-million-row CSVs from Kaggle/RBIH NFPC can be benchmarked locally via `npm run eval:external -- <path-to-file.csv>`.

## Negative / uncomfortable results (kept on purpose)
1. **Hub recall is ~100% for every method**; a 9×9 hub is easy to rank. The difference is account-level recall, which comes from the peripheral cascade (association, not independent evidence). Compare baselines against the "Layer 1+2 only" row.
2. **The label-efficiency curve improves AUC (≈0.71 → 0.77) but barely moves matched-budget F1 (≈0.19 → 0.20).** The label-free system is already strong on this threat model.
3. **Feature additions do not change standard-stream F1** (spec set 0.85 vs full 0.84, p=0.80); their value is on the adversarial suite.
4. Dropping the GDI layer improves Layer-1+2 precision on this stream; fusion is justified by robustness, not a uniform win.
5. Burst features alone close `straddle_60` but cost `minimal_ring` reliability (3/5); flow-through restores it.
6. Co-hub scoring closes nothing extra in the default set (5/5 either way) and costs −0.002 F1; it stays opt-in.
7. Merchants are excluded from scoring; compromised merchants are a known blind spot.
8. Data in the live stream is simulated, and bundled CSV samples are schema-matched extracts; upload real Kaggle/XBlock/RBIH CSVs in Ledger Lab or via `npm run eval:external`. Nothing here claims to beat deployed supervised systems such as MuleHunter.AI.
