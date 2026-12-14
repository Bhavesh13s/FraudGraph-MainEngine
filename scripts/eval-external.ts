// Evaluate FraudGraph on any external CSV dataset (IBM AML, PaySim, Ethereum Phishing, RBIH NFPC CSV).
// Usage: npx tsx scripts/eval-external.ts evaluation/datasets/ibm-aml-sample.csv
import { readFileSync } from "node:fs";
import path from "node:path";
import { analyzeExternalLedger } from "../src/engine/adapters";

const target = process.argv[2] ?? path.join(process.cwd(), "evaluation", "datasets", "ibm-aml-sample.csv");
const csv = readFileSync(target, "utf8");
const res = analyzeExternalLedger(csv);
console.log(
  JSON.stringify(
    {
      file: target,
      format: res.format,
      rows: res.rowCount,
      txCount: res.txCount,
      accounts: res.accountCount,
      merchantsExcluded: res.merchantCount,
      spanMinutes: res.spanMinutes,
      runtimeMs: res.runtimeMs,
      ringsDetected: res.rings.length,
      evaluation: res.evaluation,
      consortium: res.consortium,
      topRings: res.rings.slice(0, 5).map((r) => ({
        ringId: r.ringId,
        hub: r.hub,
        size: r.size,
        topScore: Number(r.topScore.toFixed(2)),
        flowThroughPct: r.flowThroughPct,
        plainBrief: r.plainBrief,
      })),
    },
    null,
    2,
  ),
);
