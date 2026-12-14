# FraudGraph — Signal Room

**Label-free, explainable, self-red-teaming detection of money-mule rings in UPI-style payment streams and external transaction ledgers.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Signal%20Room-ff4d2e?style=for-the-badge)](https://fraudgraph-8e5o.onrender.com/)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle%20ORM-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://orm.drizzle.team/)

> **Live Deployment:** **[https://fraudgraph-8e5o.onrender.com/](https://fraudgraph-8e5o.onrender.com/)**
> *(Hosted on Render Free Tier — initial wake-up after idle may take ~30–45 s. Click **Launch Live Demo** for instant 1-click entry into the Signal Room.)*

> **Scope & Honesty:** FraudGraph does not claim superiority over deployed supervised bank systems such as RBI's MuleHunter.AI. It is a transparent, auditable, label-free decision-support instrument that ingests streaming and CSV ledgers, explains every alert mathematically, improves with analyst feedback, and publishes its limitations.

---

## Why FraudGraph

Real-time payment networks settle in seconds, long before supervised fraud models receive confirmed chargeback labels. By the time a mule ring is reported, funds have already fanned into a collector account, fragmented across co-mules, and cashed out.

FraudGraph solves this without requiring historical fraud labels:
1. **Structural + Statistical Detection (`GDI + Louvain`):** Combines a shrinkage-regularized Mahalanobis **Graph Drift Index** (14 behavioral, entropy, burst, pass-through, and dormancy features) with seeded **Louvain community ring scoring** across rolling `15m` and `60m` windows.
2. **Exact Explainability & Counterfactuals:** Decomposes squared Mahalanobis distance additively ($c_i = z_i(\Sigma_\alpha^{-1}z)_i$, $\sum c_i = d^2$) so the feature waterfall *is* the score, paired with a **Plain-English Forensic Brief** and an interactive **Counterfactual Slider**.
3. **Visualizes Money Flow, Not Hairballs:** Renders each ring as a left-to-right **Flow Lens** (senders $\rightarrow$ hub $\rightarrow$ recipients) with directional comets, sonar hub pulses, ghost peripheral nodes, and a 240-cycle **Time Machine**.
4. **Works on External Ledgers (`Ledger Lab`):** Auto-detects and analyzes **IBM AML (`HI-Small`)**, **PaySim**, **Ethereum Phishing (`XBlock`)**, and custom UPI/bank CSV files in-browser or via CLI.
5. **Self-Red-Teaming & Zero-PII Bank Sharing:** Includes a live **Attack Injector** (9 typologies), an automated parameter **Fuzzer & Self-Play** loop, and an interactive **Two-Bank Consortium** relay using 16-hex `HMAC-SHA256` hub hashes (zero customer PII shared).
6. **Auditability & Regulatory Readiness:** Every alert transition is hash-chained (`SHA-256(prev_hash + canonical_event)`) with a live **Simulate Tamper Attack** verifier, plus print-ready **Paper Trail** HTML/PDF and **STR JSON** exports.

---

## Key Capabilities & Views

| View (`1–6`) | Purpose |
|---|---|
| **`1` Radar** | Live SSE payment graph, Flow Lens canvas (mouse + touch/pinch + zoom controls), Alert Rail, 240-cycle Time Machine, **⚡ Red-Team Attack Injector**, and **Inspector** (Plain-English Brief, waterfall, counterfactual slider, Paper Trail / STR JSON export). |
| **`2` Queue** | Keyboard-first triage table (`/` search, `↑/↓`, `Enter`), active-learning uncertainty queue, and self-gating gradient-boosted model status. |
| **`3` Ledger Lab** | Drag-and-drop CSV upload + 4 bundled schema samples (`IBM AML`, `PaySim`, `Ethereum Phishing`, `UPI Structuring`), editable column mapper, Flow Lens visualizer, Precision/Recall/F1 metrics, and two-bank consortium lift. |
| **`4` Eval Lab** | Interactive **Two-Bank Cross-Bank Blind-Spot Demo**, budget-matched baselines with 95% bootstrap CIs, label-efficiency curve, detection lead-time histogram, adversarial suite matrix, and live fuzzer/self-play runner. |
| **`5` Planner** | Interactive capacity-to-precision/recall/F1 operating-point planner with 95% confidence bands. |
| **`6` Governance** | Admin feature switches with measured ablation costs, calibration controls, **SHA-256 Audit Chain** verification + **Simulate Tamper Attack** demo, session termination, and detection constants. |

---

## Measured Benchmarks

* **Multi-Seed Simulator Evaluation (`10` seeds $\times$ `4 h`, budget-matched top 5%):**
  * **Hub Recall:** `100%` | **Median Lead Time:** `~1.0 min` (`100%` caught before fan-out completes)
  * **Account-Level F1 (with peripheral cascade):** `0.84` vs `0.06–0.12` across rule, Isolation Forest, GraphSAGE-lite, and LOSO supervised baselines
  * **Cycle Latency:** `~10 ms` median per 45 s simulated cycle
* **Adversarial Suite (9 attack typologies):** `5/5` detected across `standard`, `slow_drip`, `straddle_15`, `straddle_60`, `diluted_hub`, `minimal_ring`, `layering_chain`, `structuring`, and `dormant_awakening`.
* **External Schema Benchmarks (`evaluation/datasets/*.csv`):**
  * **PaySim schema:** `F1 = 1.00` (`20` merchants auto-excluded)
  * **Ethereum Phishing (`XBlock` schema):** `F1 = 1.00`
  * **UPI Structuring & Cross-Bank:** `F1 = 1.00`
  * **IBM AML (`HI-Small` schema):** `Precision = 1.00` centrally; two-bank HMAC relay lifts F1 from `0.38` $\rightarrow$ `0.64`.
* **Two-Bank Consortium Simulation (10 seeds):** `0.53` F1 isolated $\rightarrow$ `0.80` F1 with zero-PII HMAC sharing (`0.81` pooled upper bound).

See [`docs/EVALUATION.md`](docs/EVALUATION.md) for full methodology, confidence intervals, and published negative results.

---

## Architecture

```text
shared/detection_knobs.json   Single source of truth for all detection constants
src/
  engine/
    core.ts         PRNG, Jacobi eigendecomposition, percentile ranks, bootstrap CI, permutation tests
    sim.ts          Seeded UPI simulator + 9 parameterized attack typologies
    detect.ts       14 features, Mahalanobis GDI, Louvain ring risk, fusion, cascade, counterfactuals
    pipeline.ts     Rolling TxLog + multi-scale detection cycle
    adapters.ts     RFC-4180 CSV parser & IBM AML / PaySim / ETH / UPI forensic runner
    consortium.ts   Two-bank zero-PII HMAC-SHA256 signal sharing experiment
    lab.ts          Attack fuzzer + attacker-vs-detector self-play
    live.ts         Stateful in-process stream, alert lifecycle, calibration, learned model, SSE fan-out
    audit.ts        Canonical JSON + SHA-256 hash-chain payload
  db/
    schema.ts       Drizzle PostgreSQL schema
    index.ts        PostgreSQL Pool (DATABASE_URL) with lazy embedded PGlite fallback
    bootstrap.ts    Idempotent DDL bootstrap for zero-config local mode
  app/api/**        JWT-authenticated REST routes + /api/live/stream (SSE)
  components/       Landing, Login, App Shell, Radar, GraphCanvas, Inspector, Queue, LedgerLab, Lab, Planner, Governance
```

---

## Run Locally

### Zero-Config Quick Start (No External Postgres Needed)
```bash
git clone https://github.com/Bhavesh13s/FraudGraph-MainEngine.git
cd FraudGraph-MainEngine
npm ci
npm run build && npm run start
```
When `DATABASE_URL` is omitted, FraudGraph automatically boots an embedded WASM PostgreSQL database in `.data/pglite`.

* **1-Click Demo:** Click **Launch Live Demo** on the landing page, or sign in with `analyst / fraudgraph-analyst-2026` or `admin / fraudgraph-admin-2026` (disable in production with `FG_DEMO_MODE=0`).
* **External Postgres (Production / CI):** Set `DATABASE_URL=postgresql://...` in `.env`, run `npx drizzle-kit push --force`, and provision real accounts via `FG_NEW_PASSWORD=... npx tsx scripts/provision-admin.ts <user> admin`.
* **Deployment:** Deploy as a persistent Node web service (e.g., Render via [`render.yaml`](render.yaml) + Neon PostgreSQL, or [`Dockerfile`](Dockerfile)), not serverless functions, because the live engine runs an in-process streaming loop and SSE fan-out.

---

## Verify & Reproduce
```bash
npm test                                  # 18 unit + external adapter tests (node:test)
npm run typecheck && npm run lint         # TypeScript + ESLint
npm run eval                              # Regenerate evaluation/results/evaluation.json
npm run eval:external -- <path-to.csv>    # Evaluate external IBM AML / PaySim / ETH / RBIH CSV
npm run fuzz                              # Fuzzer + self-play + evasion fixtures
npm run fixtures                          # Replay evasion regression suite
npx tsx e2e/shots.ts                      # Playwright screenshots + axe-core accessibility check
```

---

## Hackathon Transparency & Prior-Work Disclosure
Per open-innovation hackathon guidelines:
* **Prior foundation (`c0b1e1b`):** Core Graph Drift Index math, Louvain ring fusion, UPI simulator, baseline evaluation harness, hash-chained audit schema, and Signal Room v2 visual shell.
* **Hackathon additions (`6b38ee8..HEAD`):** Zero-config embedded PGlite support, **Universal Ledger Lab** + CSV adapters (`IBM AML`, `PaySim`, `Ethereum Phishing`, `UPI Structuring`), live **Red-Team Attack Injector**, interactive **Two-Bank Consortium Blind-Spot** visualizer, **1-Click Judge Demo** & Guided Tour, **Plain-English Forensic Briefs**, **STR JSON** exports, interactive **Audit Tamper-Detection** simulator, canvas touch/pinch & zoom controls, responsive multi-screen layouts, and Render/Neon deployment.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/DECISIONS.md`](docs/DECISIONS.md), [`docs/EVALUATION.md`](docs/EVALUATION.md), and [`docs/UI_DESIGN.md`](docs/UI_DESIGN.md) for deeper technical notes.
