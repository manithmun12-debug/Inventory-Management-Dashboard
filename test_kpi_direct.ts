import { drizzle } from "drizzle-orm/mysql2";
import { sql } from "drizzle-orm";
import * as schema from "./drizzle/schema";

async function main() {
  const db = drizzle(process.env.DATABASE_URL!, { schema, mode: "default" });

  // Test 1: db.select with aggregate
  const [productStats] = await db.select({
    total: sql`COUNT(*)`,
    lowStock: sql`SUM(CASE WHEN currentStock <= lowStockThreshold THEN 1 ELSE 0 END)`,
    totalStock: sql`SUM(currentStock)`,
  }).from(schema.products);

  console.log("productStats:", JSON.stringify(productStats));
  console.log("total type:", typeof productStats?.total);
  console.log("Number(total):", Number(productStats?.total ?? 0));

  // Test 2: db.execute
  const result = await db.execute(sql`SELECT COUNT(*) as total FROM retailers WHERE status != 'Inactive'`);
  console.log("db.execute result[0]:", JSON.stringify(result[0]));
  console.log("db.execute result[1] (first field):", JSON.stringify((result as any)[1]?.[0]));

  // Test 3: Promise.all with db.execute
  const [[retailerStats], [scheduleStats]] = await Promise.all([
    db.execute(sql`SELECT COUNT(*) as total FROM retailers WHERE status != 'Inactive'`),
    db.execute(sql`SELECT COUNT(*) as total FROM schedules`),
  ]);
  console.log("retailerStats (after [[]]):", JSON.stringify(retailerStats));
  console.log("scheduleStats (after [[]]):", JSON.stringify(scheduleStats));
  console.log("retailerStats?.[0]?.total:", (retailerStats as any)?.[0]?.total);
  
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
// Extra check
