# FraudGraph

Label-free, explainable, self-red-teaming detection of money-mule rings in UPI-style and external payment streams, with an analyst interface built around the shape of the money flow.

> Not claimed: superiority over deployed supervised systems such as RBI's MuleHunter.AI. FraudGraph is the transparent, auditable, label-free option that improves with analyst feedback, ingests external CSV ledgers, and publishes where it fails.

## Run (Zero-Config Local Mode or External Postgres)
```bash
npm ci
npm run build && npm run start
# or for development:
npm run dev
```
- **Zero-config local DB:** If `DATABASE_URL` is omitted (or `pglite://...`), FraudGraph automatically boots an embedded WASM PostgreSQL instance (`.data/pglite`) with the full Drizzle schema — no Docker or external Postgres setup required.
- **External Postgres (production / CI):** Set `DATABASE_URL=postgresql://...` in `.env` and run `npx drizzle-kit push --force` before starting.
- **1-Click Demo & Credentials:** Click **Launch Live Demo** on the landing page, or sign in with `analyst / fraudgraph-analyst-2026` or `admin / fraudgraph-admin-2026` (disabled when `FG_DEMO_MODE=0`). Provision real users via `FG_NEW_PASSWORD=... npx tsx scripts/provision-admin.ts <user> admin`.
- **Deployment:** Deploy as a long-running Node web service (`Dockerfile` or `render.yaml`), not serverless functions, because the live engine runs an in-process streaming loop and SSE fan-out.

## Reproduce every number
```bash
npm test                            # unit + adapter tests (node:test)
npm run typecheck && npm run lint   # TypeScript + ESLint
npm run eval                        # evaluation/results/evaluation.json (10 seeds, ~8 min)
npm run eval:external               # run detector on IBM AML / PaySim / ETH / custom CSV
npm run fuzz                        # fuzzer, self-play, evasion fixtures
npm run fixtures                    # replay evasion regression suite
npx tsx e2e/shots.ts                # Playwright screenshots + axe (server running on :3000)
```

## What is here
* **Detection:** Graph Drift Index (shrinkage Mahalanobis, exact additive contribution split), Louvain ring scoring, percentile fusion per window scale, peripheral cascade, burst/age/flow-through features, opt-in co-hub scoring, counterfactual explanations.
* **Universal Ledger Lab (External & Real-Schema CSV Ingestion):** Streaming/in-app adapters for **IBM AML (`HI-Small` schema)**, **PaySim**, **Ethereum Phishing (`XBlock` schema)**, and generic UPI/bank CSVs with auto-column mapping, interactive Flow Lens exploration, precision/recall/F1 scoring, and two-bank consortium checks.
* **Interactive Red-Teaming & Cross-Bank Relay:** Live **Attack Injector** inside Radar (9 typologies), interactive **Two-Bank Zero-PII HMAC Signal Sharing** visualizer, attack fuzzer, and adversarial self-play.
* **Lifecycle & Compliance:** Stable ring IDs, in-place escalation, 2 h auto-close, cascading ring review, tamper-evident SHA-256 audit trail (with interactive tamper verification test), plain-English ring briefs, and **Paper Trail** HTML/PDF/STR-JSON case exports.
* **Learning:** Analyst labels → self-gating gradient-boosted signal, active-learning queue, calibration loop, operating-point planner.

## Hackathon Transparency & Prior-Work Disclosure
Per open-innovation hackathon guidelines:
- **Prior foundation (`c0b1e1b`):** Core Graph Drift Index math, Louvain ring fusion, UPI simulator, baseline evaluation harness, hash-chained audit schema, and Signal Room v2 visual shell.
- **New hackathon additions:** Zero-config embedded PGlite Postgres support, Universal CSV Ledger Lab + adapters (`IBM AML`, `PaySim`, `Ethereum Phishing`, `UPI Structuring`), live Red-Team Attack Injector in Radar, interactive Two-Bank Consortium Blind-Spot demo, 1-Click Judge Sandbox & Guided Tour, Plain-English Forensic Briefs, STR JSON case export, interactive Audit Tamper-Detection simulator, canvas touch/pinch + zoom controls, responsive multi-screen layouts, and fixed `e2e/shots.ts` / `npm run eval` tooling.

See `docs/` for `ARCHITECTURE.md`, `EVALUATION.md`, `DECISIONS.md`, and `UI_DESIGN.md`.
