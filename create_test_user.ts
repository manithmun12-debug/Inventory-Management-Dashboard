import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/mysql2";
import { eq } from "drizzle-orm";
import * as schema from "./drizzle/schema";

async function main() {
  const db = drizzle(process.env.DATABASE_URL!, { schema, mode: "default" });
  const hash = await bcrypt.hash("testpass123", 10);
  
  // Check if test user exists
  const existing = await db.select().from(schema.users).where(eq(schema.users.username, "testadmin")).limit(1);
  if (existing.length > 0) {
    // Update password
    await db.update(schema.users).set({ password: hash, status: "active", role: "admin" }).where(eq(schema.users.username, "testadmin"));
    console.log("Updated testadmin password");
  } else {
    // Create new
    await db.insert(schema.users).values({
      username: "testadmin",
      password: hash,
      name: "Test Admin",
      role: "admin",
      status: "active",
    });
    console.log("Created testadmin user");
  }
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
