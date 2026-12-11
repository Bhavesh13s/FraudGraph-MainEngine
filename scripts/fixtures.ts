// Replays every discovered evasion fixture against the current detector config.
// Exit code 1 if a fixture a human marked `patch` still evades (regression).
import { readFileSync } from "node:fs";
import { DEFAULT_KNOBS } from "../src/engine/detect";
import { replayTrial, type Fixture } from "../src/engine/lab";

const fx: Fixture[] = JSON.parse(readFileSync("evaluation/fixtures/evasions.json", "utf8"));
let bad = 0;
for (const f of fx) {
  const detected = replayTrial(f.params, f.trialSeed, DEFAULT_KNOBS);
  const regress = f.status === "patch" && !detected;
  if (regress) bad++;
  console.log(f.id.padEnd(14), f.status.padEnd(18), detected ? "now detected" : "still evades", regress ? "  <-- REGRESSION" : "");
}
console.log(`${fx.length} fixtures replayed, ${bad} regressions`);
process.exit(bad ? 1 : 0);
