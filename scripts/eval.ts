// Re-runnable evaluation: `npm run eval` regenerates evaluation/results/evaluation.json from fixed seeds.
// Nothing here was tuned on these seeds; dev/smoke seeds were 1-5. Test seeds: 101..(100+SEEDS).
import { mkdirSync, writeFileSync } from "node:fs";
import { bootstrapCI, mean, quantile } from "../src/engine/core";
import { DEFAULT_KNOBS } from "../src/engine/detect";
import { runConsortium } from "../src/engine/consortium";
import {
  TOP_GRID,
  addSupervised,
  labelEfficiency,
  metricsFor,
  pairedVs,
  runSeed,
  runTrial,
  summarize,
  variantsFor,
  type SeedRun,
} from "../src/engine/harness";
import { ATTACK_TYPES } from "../src/engine/sim";

const SEEDS = Number(process.env.EVAL_SEEDS ?? 8);
const HOURS = Number(process.env.EVAL_HOURS ?? 4);
const TRIALS = Number(process.env.EVAL_TRIALS ?? 5);
const seeds = Array.from({ length: SEEDS }, (_, i) => 101 + i);
const t0 = Date.now();
const log = (...a: unknown[]) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`, ...a);

const variants = variantsFor();
const runs: SeedRun[] = [];
for (const s of seeds) {
  runs.push(runSeed(s, { hours: HOURS, variants, baselines: true, curve: true }));
  log(`seed ${s} done: ${runs[runs.length - 1].attacks.length} attacks`);
}
addSupervised(runs);
log("supervised references trained (leave-one-seed-out)");

// ---- main comparison (budget-matched where applicable) ----
const rules = Object.keys(
  runs[0].ledgers,
).filter((k) => k.startsWith("rule:"));
const rulePerf = (name: string, idxs: number[]) => mean(idxs.map((i) => metricsFor(runs[i], runs[i].ledgers[name]).f1));
const oracleRule = rules.reduce((a, b) => (rulePerf(b, runs.map((_, i) => i)) > rulePerf(a, runs.map((_, i) => i)) ? b : a));
const looRule = (r: SeedRun, i: number) => {
  const others = runs.map((_, k) => k).filter((k) => k !== i);
  const best = rules.reduce((a, b) => (rulePerf(b, others) > rulePerf(a, others) ? b : a));
  return r.ledgers[best];
};
const main = [
  summarize(runs, "full", "FraudGraph (full, with peripheral cascade)", "label-free", (r) => r.ledgers["full"]),
  summarize(runs, "full:core", "FraudGraph (Layer 1 + 2 only, no cascade)", "label-free", (r) => r.ledgers["full:core"]),
  summarize(runs, "spec", "FraudGraph (spec feature set)", "label-free", (r) => r.ledgers["spec"]),
  summarize(runs, "default_rule", "Default rule (≥5 senders & ≥5 recipients)", "fixed thresholds", (r) => r.ledgers["default_rule"]),
  summarize(runs, "tuned_rule_oracle", `Budget-matched tuned rule (${oracleRule.replace("rule:", "")})`, "ORACLE (tuned on test seeds)", (r) => r.ledgers[oracleRule]),
  summarize(runs, "tuned_rule_loso", "Budget-matched tuned rule", "leave-one-seed-out", looRule),
  summarize(runs, "iforest_core", "Isolation Forest (core features)", "label-free", (r) => r.ledgers["iforest_core"]),
  summarize(runs, "iforest_structural", "Isolation Forest (+ structural features)", "label-free", (r) => r.ledgers["iforest_structural"]),
  summarize(runs, "sage_lite", "GraphSAGE-lite (mean aggregator + logistic head)", "supervised, leave-one-seed-out", (r) => r.ledgers["sage_lite"]),
  summarize(runs, "gb_supervised", "Gradient boosting on labels (upper reference)", "supervised, leave-one-seed-out", (r) => r.ledgers["gb_supervised"]),
];
for (const m of main) m.vsFullF1 = pairedVs(m, main[0]);

const ablation = variants.map((v) => {
  const s = summarize(runs, v.name, v.name, "ablation", (r) => r.ledgers[v.name + ":core"]);
  return { ...s, vsFullF1: pairedVs(s, summarize(runs, "full", "full", "ablation", (r) => r.ledgers["full:core"])) };
});
log("main + ablation summarised");

// ---- operating curve ----
const curve = TOP_GRID.map((q) => {
  const ms = runs.map((r) => metricsFor(r, r.ledgers[`curve:${q}`]));
  return {
    share: q,
    precision: bootstrapCI(ms.map((m) => m.precision)),
    recall: bootstrapCI(ms.map((m) => m.recall)),
    attackRecall: bootstrapCI(ms.map((m) => m.attackRecall)),
    f1: bootstrapCI(ms.map((m) => m.f1)),
    alertsPerHour: bootstrapCI(ms.map((m) => m.alertsPerHour)),
  };
});

// ---- lead time ----
const fullMetrics = runs.map((r) => metricsFor(r, r.ledgers["full:core"]));
const leads = fullMetrics.flatMap((m) => m.leadMin);
const leadTime = {
  definition: "minutes from the first fan-in edge to the first alert on any hub account of that attack; resolution = 0.75 min detection cycle",
  median: quantile(leads, 0.5),
  q1: quantile(leads, 0.25),
  q3: quantile(leads, 0.75),
  n: leads.length,
  attacks: fullMetrics.reduce((a, m) => a + m.nAttacks, 0),
  preCashOutCatch: bootstrapCI(fullMetrics.map((m) => m.preCashOut)),
  samples: leads.map((x) => Math.round(x * 100) / 100),
};

// ---- label efficiency ----
const labelEff = labelEfficiency(runs);
log("label-efficiency done");

// ---- adversarial suite ----
const advVariants = variantsFor().filter((v) => ["spec", "spec+burst", "full", "full+cohub"].includes(v.name));
const adversarial = ATTACK_TYPES.map((type) => {
  const tot: Record<string, number> = {};
  const margins: number[] = [];
  const mins: Record<string, number[]> = {};
  for (let k = 0; k < TRIALS; k++) {
    const r = runTrial(5000 + k * 17, type, advVariants, undefined, { stopOnDetect: false, every: 2 });
    margins.push(r.margin);
    for (const v of advVariants) {
      tot[v.name] = (tot[v.name] ?? 0) + (r.detected[v.name] ? 1 : 0);
      if (r.minutesToDetect[v.name] != null) (mins[v.name] ??= []).push(r.minutesToDetect[v.name]!);
    }
  }
  log(`adversarial ${type}:`, JSON.stringify(tot));
  return { type, trials: TRIALS, detected: tot, medianMinutes: Object.fromEntries(Object.entries(mins).map(([k, v]) => [k, quantile(v, 0.5)])) };
});

// ---- consortium ----
const consSeeds = seeds.slice(0, Math.min(6, SEEDS));
const cons = consSeeds.map((s) => runConsortium(s, 3));
const consAgg = (pick: (r: (typeof cons)[number]) => import("../src/engine/harness").RunMetrics) => ({
  attackRecall: bootstrapCI(cons.map((c) => pick(c).attackRecall)),
  precision: bootstrapCI(cons.map((c) => pick(c).precision)),
  recall: bootstrapCI(cons.map((c) => pick(c).recall)),
  f1: bootstrapCI(cons.map((c) => pick(c).f1)),
});
const consortium = {
  description:
    "Two simulated institutions, accounts split by hash. Each sees only transactions touching its customers. 'shared' exchanges only keyed HMAC hashes of flagged hubs; 'central' is the pooled upper bound.",
  seeds: consSeeds,
  isolated: consAgg((c) => c.isolated),
  shared: consAgg((c) => c.shared),
  central: consAgg((c) => c.central),
  hashesPublishedPerSeed: mean(cons.map((c) => c.sharedHashesPublished)),
};
log("consortium done");

const cycleMs = runs.flatMap((r) => r.cycleMs);
const conds = runs.flatMap((r) => r.conds);
const out = {
  meta: {
    generatedAt: new Date().toISOString(),
    seeds,
    hours: HOURS,
    trialsPerAttack: TRIALS,
    knobsVersion: DEFAULT_KNOBS.version,
    runtimeSeconds: Math.round((Date.now() - t0) / 1000),
    reproduce: "npm run eval",
    notes: [
      "Test seeds 101.. were not used to tune any constant. Constants come from shared/detection_knobs.json as specified.",
      "Tuned-rule 'oracle' picks the best single-feature rule on the test seeds themselves and is labelled ORACLE.",
      "Supervised references are trained leave-one-seed-out on simulator ground truth: an upper reference, not a deployable system.",
      "GraphSAGE-lite is a one-hop mean-aggregator with a logistic head, NOT a deep GNN. A deep GCN/GraphSAGE remains future work.",
      "Merchants are excluded from scoring as a verified-entity allow-list; a compromised merchant account would evade by design.",
    ],
  },
  main,
  ablation,
  curve,
  leadTime,
  labelEfficiency: labelEff,
  adversarial,
  consortium,
  runtime: { cycleMsMedian: quantile(cycleMs, 0.5), cycleMsP95: quantile(cycleMs, 0.95), conditionMedian: quantile(conds, 0.5), conditionMax: Math.max(...conds) },
};
mkdirSync("evaluation/results", { recursive: true });
writeFileSync("evaluation/results/evaluation.json", JSON.stringify(out, null, 1));
log("wrote evaluation/results/evaluation.json");
for (const m of main) console.log(m.method.padEnd(22), "hubRecall", m.metrics.attackRecall.mean.toFixed(2), "P", m.metrics.precision.mean.toFixed(2), "R", m.metrics.recall.mean.toFixed(2), "F1", m.metrics.f1.mean.toFixed(2), "alerts/h", m.metrics.alertsPerHour.mean.toFixed(0));
