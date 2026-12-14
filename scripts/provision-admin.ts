// Admin provisioning (there is no public registration):
//   FG_NEW_PASSWORD='at-least-12-chars' npx tsx scripts/provision-admin.ts <username> [analyst|admin]
import "dotenv/config";
import { eq } from "drizzle-orm";

async function main() {
  const [username, role = "admin"] = process.argv.slice(2);
  const password = process.env.FG_NEW_PASSWORD;
  if (!username || !password) throw new Error("usage: FG_NEW_PASSWORD=... tsx scripts/provision-admin.ts <username> [analyst|admin]");
  if (!["analyst", "admin"].includes(role)) throw new Error("role must be analyst|admin");
  const { db, ensureDbReady, pool } = await import("../src/db");
  await ensureDbReady();
  const { users } = await import("../src/db/schema");
  const { hashPassword } = await import("../src/lib/auth");
  const hash = hashPassword(password);
  const ex = await db.select().from(users).where(eq(users.username, username.toLowerCase()));
  if (ex.length) await db.update(users).set({ passwordHash: hash, role, disabled: false }).where(eq(users.id, ex[0].id));
  else await db.insert(users).values({ username: username.toLowerCase(), passwordHash: hash, role });
  console.log(`provisioned ${username} (${role})`);
  await pool?.end();
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
