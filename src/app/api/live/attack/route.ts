import { ensureEngine } from "@/engine/live";
import { ATTACK_TYPES, type AttackParams } from "@/engine/sim";
import { guard, HttpError, json, requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return guard(async () => {
    const s = await requireAuth(req);
    if (process.env.FG_DEMO_MODE === "0" && s.role !== "admin") {
      throw new HttpError(403, "forbidden", "Admin role required when demo mode is off");
    }
    const body = (await req.json().catch(() => ({}))) as {
      type?: string;
      params?: Partial<AttackParams>;
      advanceCycles?: number;
    };
    const type = body.type ?? "standard";
    if (!(ATTACK_TYPES as readonly string[]).includes(type)) {
      throw new HttpError(400, "bad_request", `Unknown attack type: ${type}`);
    }
    const e = await ensureEngine();
    const result = await e.launchAttack(type, body.params, body.advanceCycles ?? 7);
    return json({ v: 1, ...result });
  });
}
