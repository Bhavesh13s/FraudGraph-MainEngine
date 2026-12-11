// Visual QA + a11y smoke: npx tsx e2e/shots.ts  (needs the production server on :3000)
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1600, height: 960 } });
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
  p.on("console", (m) => m.type() === "error" && errs.push("console: " + m.text().slice(0, 200)));
  await p.goto("http://127.0.0.1:3000");
  await p.waitForTimeout(1500);
  await p.screenshot({ path: "/tmp/shots/1-login.png" });
  await p.fill('input[type="password"]', "fraudgraph-admin-2026");
  await p.fill('input[type="text"]', "admin");
  await p.click("button.btn-hot");
  await p.waitForTimeout(9000);
  await p.screenshot({ path: "/tmp/shots/2-radar.png" });
  const first = p.locator("button.focusable.w-full").first();
  await first.click();
  await p.waitForTimeout(3500);
  await p.screenshot({ path: "/tmp/shots/3-inspector.png" });
  for (const [k, n] of [["2", "queue"], ["3", "lab"], ["4", "planner"], ["5", "gov"]] as const) {
    await p.keyboard.press(k);
    await p.waitForTimeout(2200);
    await p.screenshot({ path: `/tmp/shots/${k}-${n}.png` });
  }
  const axe = await new AxeBuilder({ page: p }).analyze();
  console.log("axe violations:", axe.violations.map((v) => `${v.id}(${v.nodes.length}) ${v.impact}`).join(", ") || "none");
  console.log("errors:", errs.length ? errs.join("\n") : "none");
  await b.close();
})();
