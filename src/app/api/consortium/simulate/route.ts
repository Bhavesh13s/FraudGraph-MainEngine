import { createHmac } from "node:crypto";
import type { Tx } from "@/engine/core";
import { DEFAULT_KNOBS, mergeKnobs, type DetectCtx } from "@/engine/detect";
import { computeWindows, selectFrom, TxLog } from "@/engine/pipeline";
import { Simulator } from "@/engine/sim";
import { guard, json, requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return guard(async () => {
    await requireAuth(req);
    const body = (await req.json().catch(() => ({}))) as { seed?: number; splitSenders?: number; splitReceivers?: number };
    const seed = Number.isFinite(body.seed) ? Number(body.seed) : 42;
    const nIn = Math.max(4, Math.min(12, Number(body.splitSenders ?? 7)));
    const nOut = Math.max(4, Math.min(12, Number(body.splitReceivers ?? 7)));

    const sim = new Simulator({ seed, attackProb: 0, users: 240, merchants: 18, others: 8, rate: 0.4 });
    const log = new TxLog();
    for (let i = 0; i < 60; i++) log.push(sim.step());
    const t0 = sim.t;

    // Assign banks explicitly so the split ring has inflows on Bank A -> Hub (Bank B) -> cash-outs on Bank B & A
    const bankOf = (id: string): "Bank A (HDFC-sim)" | "Bank B (SBI-sim)" => {
      if (id.includes(".bankA.")) return "Bank A (HDFC-sim)";
      if (id.includes(".bankB.")) return "Bank B (SBI-sim)";
      let h = 2166136261;
      for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
      return (h >>> 0) % 2 === 0 ? "Bank A (HDFC-sim)" : "Bank B (SBI-sim)";
    };

    const hub = `mule.hub.bankB.901@oksbi`;
    const senders = Array.from({ length: nIn }, (_, i) => `sender.bankA.${i + 1}@okhdfcbank`);
    const receivers = Array.from({ length: nOut }, (_, i) => `cashout.bankB.${i + 1}@oksbi`);
    const ringTxs: Tx[] = [];
    let tid = 900_000;
    for (let i = 0; i < senders.length; i++) {
      ringTxs.push({ id: ++tid, s: senders[i], r: hub, amt: 44000 + i * 350, t: t0 + 10 + i * 12, sPrev: t0 - 86400, rPrev: t0 - 86400 * 45 });
    }
    for (let i = 0; i < receivers.length; i++) {
      ringTxs.push({ id: ++tid, s: hub, r: receivers[i], amt: 41500 + i * 310, t: t0 + 140 + i * 14, sPrev: t0 - 86400 * 45, rPrev: t0 - 86400 });
    }
    const allTxs = [...log.window(t0, 60), ...ringTxs];
    const tEnd = t0 + 300;
    const bankALog = new TxLog();
    const bankBLog = new TxLog();
    for (const tx of allTxs) {
      const a = bankOf(tx.s);
      const b = bankOf(tx.r);
      if (a === "Bank A (HDFC-sim)" || b === "Bank A (HDFC-sim)") bankALog.push([tx]);
      if (a === "Bank B (SBI-sim)" || b === "Bank B (SBI-sim)") bankBLog.push([tx]);
    }

    const baseCtx: DetectCtx = {
      firstSeen: (id) => sim.info(id)?.firstSeen ?? t0 - 5 * 86400,
      kind: (id) => sim.info(id)?.kind ?? "user",
    };
    const knobs = mergeKnobs(DEFAULT_KNOBS, { fusion: { min_gdi: 2.3 } });

    const runBank = (bankName: "Bank A (HDFC-sim)" | "Bank B (SBI-sim)", bLog: TxLog) => {
      const ctxB: DetectCtx = {
        firstSeen: baseCtx.firstSeen,
        kind: (id) => (bankOf(id) === bankName ? baseCtx.kind(id) : "merchant"),
      };
      const det = selectFrom(computeWindows(bLog, tEnd, ctxB, knobs, false), knobs);
      const primary = det.primary.map((h) => h.id);
      const peripheral = det.peripheral.map((p) => p.id);
      return { primary, peripheral, flagged: [...new Set([...primary, ...peripheral])] };
    };

    const resA = runBank("Bank A (HDFC-sim)", bankALog);
    const resB = runBank("Bank B (SBI-sim)", bankBLog);

    const key = `consortium-epoch-${seed}`;
    const hmac = (id: string) => createHmac("sha256", key).update(id).digest("hex").slice(0, 16);
    const publishedFromB = resB.primary.map((id) => ({ accountMasked: id.replace(/(?<=.{3}).(?=[^@]*@)/g, "•"), hmacHash: hmac(id) }));
    const publishedSetB = new Set(publishedFromB.map((x) => x.hmacHash));

    const recoveredAtBankA: string[] = [];
    for (const tx of bankALog.window(tEnd, 60)) {
      for (const [me, cp] of [
        [tx.s, tx.r],
        [tx.r, tx.s],
      ] as const) {
        if (bankOf(me) !== "Bank A (HDFC-sim)" || bankOf(cp) === "Bank A (HDFC-sim)") continue;
        if (publishedSetB.has(hmac(cp)) && !resA.flagged.includes(me)) recoveredAtBankA.push(me);
      }
    }

    const truthRing = new Set([hub, ...senders, ...receivers]);
    const isolatedHits = new Set([...resA.flagged, ...resB.flagged].filter((x) => truthRing.has(x)));
    const sharedHits = new Set([...isolatedHits, ...recoveredAtBankA.filter((x) => truthRing.has(x))]);

    return json({
      v: 1,
      scenario: {
        hub,
        hubBank: "Bank B (SBI-sim)",
        sendersCount: senders.length,
        sendersBank: "Bank A (HDFC-sim)",
        receiversCount: receivers.length,
        receiversBank: "Bank B (SBI-sim)",
        ringTotalAccounts: truthRing.size,
      },
      isolated: {
        bankAFlagged: resA.flagged.filter((x) => truthRing.has(x)),
        bankBFlagged: resB.flagged.filter((x) => truthRing.has(x)),
        ringCoverage: isolatedHits.size / truthRing.size,
      },
      relay: {
        algorithm: "HMAC-SHA256 (16-hex prefix, rotated epoch key)",
        piiShared: false,
        publishedHashes: publishedFromB,
      },
      shared: {
        recoveredSendersAtBankA: recoveredAtBankA,
        totalRingCaptured: sharedHits.size,
        ringCoverage: sharedHits.size / truthRing.size,
      },
    });
  });
}
