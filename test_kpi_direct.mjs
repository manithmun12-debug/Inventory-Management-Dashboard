import { drizzle } from "drizzle-orm/mysql2";
import { sql } from "drizzle-orm";
import * as schema from "./drizzle/schema.js";

const db = drizzle(process.env.DATABASE_URL, { schema, mode: "default" });

// Replicate getDashboardKPIs logic
const [productStats] = await db.select({
  total: sql`COUNT(*)`,
  lowStock: sql`SUM(CASE WHEN currentStock <= lowStockThreshold THEN 1 ELSE 0 END)`,
  totalStock: sql`SUM(currentStock)`,
}).from(schema.products);

console.log("productStats:", JSON.stringify(productStats));
console.log("total type:", typeof productStats?.total);
console.log("Number(total):", Number(productStats?.total ?? 0));

const [inStats] = await db.select({ total: sql`COALESCE(SUM(quantity),0)` }).from(schema.inTransactions);
console.log("inStats:", JSON.stringify(inStats));

// Test db.execute
const result = await db.execute(sql`SELECT COUNT(*) as total FROM retailers WHERE status != 'Inactive'`);
console.log("db.execute result type:", typeof result);
console.log("db.execute result[0]:", JSON.stringify(result[0]));
console.log("db.execute result[1] (first field):", JSON.stringify(result[1]?.[0]));

// Test Promise.all with db.execute
const [[retailerStats], [scheduleStats]] = await Promise.all([
  db.execute(sql`SELECT COUNT(*) as total FROM retailers WHERE status != 'Inactive'`),
  db.execute(sql`SELECT COUNT(*) as total FROM schedules`),
]);
console.log("retailerStats (after [[]]):", JSON.stringify(retailerStats));
console.log("scheduleStats (after [[]]):", JSON.stringify(scheduleStats));
console.log("retailerStats?.[0]?.total:", retailerStats?.[0]?.total);

