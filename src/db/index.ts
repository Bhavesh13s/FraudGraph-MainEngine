import { mkdirSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { Pool } from "pg";
import { BOOTSTRAP_SQL } from "./bootstrap";

const databaseUrl = process.env.DATABASE_URL?.trim();
const usePglite = !databaseUrl || databaseUrl.startsWith("pglite://");

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
  __fgPglite?: PGlite;
  __fgPgLiteDrizzle?: PgliteDatabase;
  __fgPgDrizzle?: NodePgDatabase;
  __fgDbReady?: Promise<void>;
};

export const pool: Pool | null = usePglite
  ? null
  : (globalForDb.__arenaNextJsPostgresqlPool ?? new Pool({ connectionString: databaseUrl }));

function getPglite(): PGlite {
  if (!globalForDb.__fgPglite) {
    const dir = databaseUrl?.startsWith("pglite://")
      ? databaseUrl.slice("pglite://".length)
      : path.join(process.cwd(), ".data", "pglite");
    if (dir !== "memory://") mkdirSync(dir, { recursive: true });
    globalForDb.__fgPglite = dir === "memory://" ? new PGlite() : new PGlite(dir);
  }
  return globalForDb.__fgPglite;
}

function getPgLiteDb(): PgliteDatabase {
  if (!globalForDb.__fgPgLiteDrizzle) {
    globalForDb.__fgPgLiteDrizzle = drizzlePglite(getPglite());
  }
  return globalForDb.__fgPgLiteDrizzle;
}

function getPgDb(): NodePgDatabase {
  if (!globalForDb.__fgPgDrizzle) {
    globalForDb.__fgPgDrizzle = drizzlePg(pool!);
  }
  return globalForDb.__fgPgDrizzle;
}

// Lazy proxy ensures PGlite is never instantiated at module import time during Next.js build workers.
export const db: NodePgDatabase = new Proxy({} as NodePgDatabase, {
  get(_, prop) {
    const target = (usePglite ? getPgLiteDb() : getPgDb()) as unknown as Record<PropertyKey, unknown>;
    const val = target[prop];
    return typeof val === "function" ? val.bind(target) : val;
  },
});

if (process.env.NODE_ENV !== "production" && pool) {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const dbMode = usePglite ? "pglite" : "postgres";

export async function ensureDbReady(): Promise<void> {
  if (!usePglite) return;
  if (!globalForDb.__fgDbReady) {
    globalForDb.__fgDbReady = (async () => {
      const client = getPglite();
      await client.waitReady;
      await client.exec(BOOTSTRAP_SQL);
    })();
  }
  return globalForDb.__fgDbReady;
}
