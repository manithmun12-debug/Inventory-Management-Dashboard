import { drizzle } from "drizzle-orm/mysql2";
import { sql } from "drizzle-orm";

const db = drizzle(process.env.DATABASE_URL);

// Test 1: db.execute returns [rows, fields] for mysql2
const result = await db.execute(sql`SELECT COUNT(*) as total, SUM(currentStock) as totalStock FROM products`);
console.log("db.execute result length:", result.length);
console.log("db.execute result[0]:", JSON.stringify(result[0]));
console.log("db.execute result[1]:", JSON.stringify(result[1]?.slice?.(0,2)));

// Test 2: db.select with sql aggregate
const { drizzle: d2 } = await import("drizzle-orm/mysql2");
const { products } = await import("./drizzle/schema.js");
const [productStats] = await db.select({
  total: sql`COUNT(*)`,
  lowStock: sql`SUM(CASE WHEN currentStock <= lowStockThreshold THEN 1 ELSE 0 END)`,
  totalStock: sql`SUM(currentStock)`,
}).from(products);
console.log("productStats:", JSON.stringify(productStats));

