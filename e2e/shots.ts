// Visual QA + a11y smoke: npx tsx e2e/shots.ts  (needs the server running on :3000)
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

(async () => {
  const outDir = path.join(os.tmpdir(), "fraudgraph-shots");
  mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 960 } });
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  p.on("console", (m) => m.type() === "error" && errs.push("console: " + m.text().slice(0, 200)));

  await p.goto("http://127.0.0.1:3000");
  await p.waitForTimeout(1200);
  await p.screenshot({ path: path.join(outDir, "0-landing.png") });

  await p.getByRole("button", { name: /Launch Live Demo/i }).click();
  await p.waitForTimeout(5000);
  const gotIt = p.getByRole("button", { name: /Got it/i });
  if (await gotIt.isVisible().catch(() => false)) await gotIt.click();

  await p.screenshot({ path: path.join(outDir, "1-radar.png") });
  const firstRing = p.locator("button.focusable.w-full").first();
  if (await firstRing.isVisible().catch(() => false)) {
    await firstRing.click();
    await p.waitForTimeout(2000);
    await p.screenshot({ path: path.join(outDir, "1b-inspector.png") });
  }

  for (const [k, n] of [
    ["2", "queue"],
    ["3", "ledger"],
    ["4", "lab"],
    ["5", "planner"],
    ["6", "gov"],
  ] as const) {
    await p.keyboard.press(k);
    await p.waitForTimeout(1800);
    await p.screenshot({ path: path.join(outDir, `${k}-${n}.png`) });
  }

  const axe = await new AxeBuilder({ page: p }).analyze();
  console.log("shots saved in:", outDir);
  console.log("axe violations:", axe.violations.map((v) => `${v.id}(${v.nodes.length}) ${v.impact}`).join(", ") || "none");
  console.log("errors:", errs.length ? errs.join("\n") : "none");
  await b.close();
})();
