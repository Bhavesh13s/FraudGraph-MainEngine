import { createHash } from "node:crypto";
import { asc } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { alertEvents } from "@/db/schema";
import { auditPayload } from "@/engine/audit";
import { guard, json, requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Non-destructive tamper-evidence demonstration: verifies the real persisted audit chain,
// then simulates mutating one record in memory and re-runs verification to show the exact break point.
export async function POST(req: Request) {
  return guard(async () => {
    await requireAuth(req);
    await ensureDbReady();
    const body = (await req.json().catch(() => ({}))) as { targetIndex?: number };
    const all = await db.select().from(alertEvents).orderBy(asc(alertEvents.id));
    if (!all.length) {
      return json({
        v: 1,
        empty: true,
        message: "No audit events persisted yet; wait one detection cycle and retry.",
      });
    }

    const verify = (rows: typeof all) => {
      let prev = rows[0]?.prevHash ?? "GENESIS";
      for (const r of rows) {
        const expected = createHash("sha256")
          .update(prev + auditPayload({ alertId: r.alertId, ringId: r.ringId, event: r.event, from: r.fromStatus, to: r.toStatus, actor: r.actor, detail: r.detail, t: r.t }))
          .digest("hex");
        if (r.prevHash !== prev || expected !== r.hash) {
          return { ok: false, checked: rows.length, brokenAtId: r.id, storedHash: r.hash, recomputedHash: expected };
        }
        prev = r.hash;
      }
      return { ok: true, checked: rows.length, brokenAtId: null, storedHash: null, recomputedHash: null };
    };

    const baseline = verify(all);
    const idx = Math.max(0, Math.min(all.length - 1, body.targetIndex ?? Math.floor(all.length / 2)));
    const target = all[idx];
    const tampered = all.map((r, i) => (i === idx ? { ...r, actor: "tampered_insider", toStatus: "false_positive" } : r));
    const afterTamper = verify(tampered);

    return json({
      v: 1,
      empty: false,
      baseline,
      mutatedEvent: {
        id: target.id,
        ringId: target.ringId,
        originalActor: target.actor,
        originalToStatus: target.toStatus,
        simulatedActor: "tampered_insider",
        simulatedToStatus: "false_positive",
      },
      afterTamper,
    });
  });
}
