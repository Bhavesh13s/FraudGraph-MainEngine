import { eq } from "drizzle-orm";
import { db, ensureDbReady } from "@/db";
import { users } from "@/db/schema";
import { ensureEngine } from "@/engine/live";
import { cookieHeader, ensureDemoUsers, guard, HttpError, json, signToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return guard(async () => {
    if (process.env.FG_DEMO_MODE === "0") {
      throw new HttpError(403, "demo_disabled", "Demo mode is disabled in this environment");
    }
    const body = (await req.json().catch(() => ({}))) as { role?: "analyst" | "admin" };
    const username = body.role === "admin" ? "admin" : "analyst";
    await ensureDbReady();
    await ensureDemoUsers();
    await ensureEngine();
    const u = (await db.select().from(users).where(eq(users.username, username)))[0];
    if (!u || u.disabled) throw new HttpError(404, "not_found", "Demo user unavailable");
    const token = await signToken(u);
    return json(
      { v: 1, token, user: { username: u.username, role: u.role } },
      { headers: { "set-cookie": cookieHeader(token) } },
    );
  });
}
