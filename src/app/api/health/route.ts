import { db, dbMode, ensureDbReady } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureDbReady();
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, db: dbMode });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
