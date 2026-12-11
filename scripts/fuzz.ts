// Offline fuzz + self-play: writes evaluation/results/fuzz.json and evaluation/fixtures/evasions.json
import { mkdirSync, writeFileSync } from "node:fs";
import { DEFAULT_KNOBS } from "../src/engine/detect";
import { runFuzz, runSelfPlay } from "../src/engine/lab";
const t0 = Date.now();
(async () => {
  const budget = Number(process.env.FUZZ_BUDGET ?? 60);
  const fuzz = await runFuzz({ budget, seed: 4242, knobs: DEFAULT_KNOBS }, (d, t) => { if (d % 10 === 0) console.log(`fuzz ${d}/${t}`); });
  const sp = await runSelfPlay({ rounds: Number(process.env.SP_ROUNDS ?? 4), budgetPerRound: Number(process.env.SP_BUDGET ?? 24), seed: 777, knobs: DEFAULT_KNOBS }, (d, t) => { if (d % 12 === 0) console.log(`selfplay ${d}/${t}`); });
  mkdirSync("evaluation/results", { recursive: true });
  mkdirSync("evaluation/fixtures", { recursive: true });
  writeFileSync("evaluation/results/fuzz.json", JSON.stringify({ generatedAt: new Date().toISOString(), seconds: (Date.now() - t0) / 1000, fuzz, selfPlay: { rounds: sp.rounds, note: sp.note } }, null, 1));
  writeFileSync("evaluation/fixtures/evasions.json", JSON.stringify([...fuzz.fixtures, ...sp.fixtures], null, 1));
  console.log("fuzz evasion", fuzz.evasionRate.toFixed(2), "rounds", sp.rounds.map((r) => r.evasionRate.toFixed(2)).join(","), "fixtures", fuzz.fixtures.length + sp.fixtures.length);
})();
