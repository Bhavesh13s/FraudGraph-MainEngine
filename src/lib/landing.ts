/** Public, non-sensitive evaluation headline numbers shown on the landing page.
 *  Built on the server from evaluation/results/evaluation.json (see src/app/page.tsx),
 *  so unauthenticated visitors never need to hit an auth-guarded /api route. */
export interface LandingBar {
  label: string;
  tag: string;
  v: number;
  hot?: boolean;
}
export interface LandingStats {
  seeds: number;
  attacks: number;
  attackRecall: number; // 0..1, FraudGraph (full) attack-level recall
  leadMedian: number; // minutes
  f1: number;
  nextBestF1: number;
  cycleMs: number;
  bars: LandingBar[];
  adversarial: { type: string; detected: number; trials: number }[];
}

interface EvalLike {
  meta?: { seeds?: unknown[] };
  main?: { method: string; metrics: { f1: { mean: number }; attackRecall?: { mean: number } } }[];
  leadTime?: { median: number; attacks: number };
  runtime?: { cycleMsMedian: number };
  adversarial?: { type: string; trials: number; detected: Record<string, number> }[];
}

const BARS: { key: string; label: string; tag: string; hot?: boolean }[] = [
  { key: "full", label: "FraudGraph", tag: "label-free", hot: true },
  { key: "sage_lite", label: "GraphSAGE-lite", tag: "supervised" },
  { key: "default_rule", label: "Default rule (≥5 in, ≥5 out)", tag: "fixed thresholds" },
  { key: "gb_supervised", label: "Gradient boosting on labels", tag: "supervised upper ref." },
  { key: "tuned_rule_loso", label: "Budget-matched tuned rule", tag: "leave-one-seed-out" },
  { key: "iforest_structural", label: "Isolation Forest", tag: "label-free" },
];

export function buildLandingStats(ev: unknown): LandingStats | null {
  const e = ev as EvalLike | null;
  if (!e?.main || !e.leadTime || !e.runtime) return null;
  const f1 = (k: string) => e.main!.find((x) => x.method === k)?.metrics.f1.mean ?? 0;
  const full = e.main.find((x) => x.method === "full");
  const rivals = ["sage_lite", "default_rule", "gb_supervised", "iforest_structural"].map(f1);
  return {
    seeds: e.meta?.seeds?.length ?? 0,
    attacks: e.leadTime.attacks,
    attackRecall: full?.metrics.attackRecall?.mean ?? 0,
    leadMedian: e.leadTime.median,
    f1: f1("full"),
    nextBestF1: Math.max(...rivals),
    cycleMs: e.runtime.cycleMsMedian,
    bars: BARS.map((b) => ({ label: b.label, tag: b.tag, hot: b.hot, v: f1(b.key) })),
    adversarial: (e.adversarial ?? []).map((a) => ({ type: a.type, detected: a.detected.full ?? 0, trials: a.trials })),
  };
}
