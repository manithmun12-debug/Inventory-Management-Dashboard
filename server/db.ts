import { eq, and, sql, desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import bcrypt from "bcryptjs";
import {
  users, products, inTransactions, outTransactions,
  stockAdjustments, auditLogs, offboardingProducts,
  budgetSetups, budgetActuals, productLocations,
  type InsertUser, type InsertProduct,
  type InsertInTransaction, type InsertOutTransaction,
  type InsertStockAdjustment, type InsertAuditLog,
  type InsertOffboardingProduct, type InsertBudgetSetup,
  type InsertBudgetActual,
} from "../drizzle/schema";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export async function loginUser(username: string, password: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const result = await db.select().from(users)
    .where(and(eq(users.username, username), eq(users.status, "active")))
    .limit(1);
  const user = result[0];
  if (!user || !user.password) return null;
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return null;
  return user;
}

export async function createUser(data: { username: string; password: string; name?: string; role?: "admin" | "viewer"; customRoleId?: number; customRoleName?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const hash = await bcrypt.hash(data.password, 10);
  await db.insert(users).values({
    username: data.username,
    password: hash,
    name: data.name ?? data.username,
    role: data.role ?? "viewer",
    status: "active",
    openId: `local-${data.username}-${Date.now()}`,
  } as InsertUser);
  const result = await db.select().from(users).where(eq(users.username, data.username)).limit(1);
  const created = result[0];
  // Store custom role association if provided
  if (created && data.customRoleId) {
    await db.execute(sql`UPDATE users SET custom_role_id = ${data.customRoleId}, custom_role_name = ${data.customRoleName ?? null} WHERE id = ${created.id}`);
  }
  return created;
}

export async function getUserById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return result[0] ?? null;
}

export async function listUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.execute(sql`SELECT id, username, name, role, status, createdAt, custom_role_id as customRoleId, custom_role_name as customRoleName FROM users ORDER BY createdAt DESC`).then((r: any) => r[0] as any[]);
}

export async function updateUserRole(id: number, role: "admin" | "viewer", customRoleId?: number, customRoleName?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set({ role }).where(eq(users.id, id));
  // Update custom role association
  await db.execute(sql`UPDATE users SET custom_role_id = ${customRoleId ?? null}, custom_role_name = ${customRoleName ?? null} WHERE id = ${id}`);
}

export async function updateUserStatus(id: number, status: "active" | "inactive") {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(users).set({ status }).where(eq(users.id, id));
}

export async function changePassword(id: number, newPassword: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const hash = await bcrypt.hash(newPassword, 10);
  await db.update(users).set({ password: hash }).where(eq(users.id, id));
}

// ─── Audit Log ────────────────────────────────────────────────────────────────

export async function insertAuditLog(data: InsertAuditLog) {
  const db = await getDb();
  if (!db) return;
  await db.insert(auditLogs).values(data);
}

export async function listAuditLogs(limit = 500) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit);
}

// ─── Products ─────────────────────────────────────────────────────────────────

export async function listProducts() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(products).orderBy(desc(products.createdAt));
}

export async function getProductById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(products).where(eq(products.id, id)).limit(1);
  return result[0] ?? null;
}

export async function createProduct(data: InsertProduct, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(products).values(data).$returningId();
  await insertAuditLog({ actor, action: "CREATE", module: "Products", targetId: result.id, description: `Created product: ${data.name} (SKU: ${data.sku})` });
  return result;
}

export async function updateProduct(id: number, data: Partial<InsertProduct>, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(products).set(data).where(eq(products.id, id));
  await insertAuditLog({ actor, action: "UPDATE", module: "Products", targetId: id, description: `Updated product ID ${id}` });
}

export async function deleteProduct(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(products).where(eq(products.id, id));
  await insertAuditLog({ actor, action: "DELETE", module: "Products", targetId: id, description: `Deleted product ID ${id}` });
}

// ─── IN Transactions ──────────────────────────────────────────────────────────

export async function listInTransactions(filters?: { dateFrom?: string; dateTo?: string; location?: string }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters?.dateFrom) conditions.push(sql`${inTransactions.transactionDate} >= ${filters.dateFrom}`);
  if (filters?.dateTo) conditions.push(sql`${inTransactions.transactionDate} <= ${filters.dateTo}`);
  if (filters?.location) conditions.push(eq(inTransactions.location, filters.location));
  const rows = conditions.length
    ? await db.select().from(inTransactions).where(and(...conditions)).orderBy(desc(inTransactions.transactionDate))
    : await db.select().from(inTransactions).orderBy(desc(inTransactions.transactionDate));
  return rows;
}

export async function createInTransaction(data: InsertInTransaction, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(inTransactions).values({ ...data, actor }).$returningId();
  // Update product stock
  await db.update(products).set({ currentStock: sql`currentStock + ${data.quantity}` }).where(eq(products.id, data.productId));
  await insertAuditLog({ actor, action: "CREATE", module: "IN Transactions", targetId: result.id, description: `IN transaction: qty ${data.quantity} for product ID ${data.productId}` });
  return result;
}

export async function updateInTransaction(id: number, data: Partial<InsertInTransaction>, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // Adjust stock delta
  const old = await db.select().from(inTransactions).where(eq(inTransactions.id, id)).limit(1);
  if (old[0] && data.quantity !== undefined) {
    const delta = data.quantity - old[0].quantity;
    await db.update(products).set({ currentStock: sql`currentStock + ${delta}` }).where(eq(products.id, old[0].productId));
  }
  await db.update(inTransactions).set(data).where(eq(inTransactions.id, id));
  await insertAuditLog({ actor, action: "UPDATE", module: "IN Transactions", targetId: id, description: `Updated IN transaction ID ${id}` });
}

export async function deleteInTransaction(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const old = await db.select().from(inTransactions).where(eq(inTransactions.id, id)).limit(1);
  if (old[0]) {
    await db.update(products).set({ currentStock: sql`currentStock - ${old[0].quantity}` }).where(eq(products.id, old[0].productId));
  }
  await db.delete(inTransactions).where(eq(inTransactions.id, id));
  await insertAuditLog({ actor, action: "DELETE", module: "IN Transactions", targetId: id, description: `Deleted IN transaction ID ${id}` });
}

// ─── OUT Transactions ─────────────────────────────────────────────────────────

export async function listOutTransactions(filters?: { dateFrom?: string; dateTo?: string }) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (filters?.dateFrom) conditions.push(sql`${outTransactions.transactionDate} >= ${filters.dateFrom}`);
  if (filters?.dateTo) conditions.push(sql`${outTransactions.transactionDate} <= ${filters.dateTo}`);
  const rows = conditions.length
    ? await db.select().from(outTransactions).where(and(...conditions)).orderBy(desc(outTransactions.transactionDate))
    : await db.select().from(outTransactions).orderBy(desc(outTransactions.transactionDate));
  return rows;
}

export async function createOutTransaction(data: InsertOutTransaction, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(outTransactions).values({ ...data, actor }).$returningId();
  await db.update(products).set({ currentStock: sql`currentStock - ${data.quantity}` }).where(eq(products.id, data.productId));
  await insertAuditLog({ actor, action: "CREATE", module: "OUT Transactions", targetId: result.id, description: `OUT transaction: qty ${data.quantity} for product ID ${data.productId}` });
  return result;
}

export async function updateOutTransaction(id: number, data: Partial<InsertOutTransaction>, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const old = await db.select().from(outTransactions).where(eq(outTransactions.id, id)).limit(1);
  if (old[0] && data.quantity !== undefined) {
    const delta = data.quantity - old[0].quantity;
    await db.update(products).set({ currentStock: sql`currentStock - ${delta}` }).where(eq(products.id, old[0].productId));
  }
  await db.update(outTransactions).set(data).where(eq(outTransactions.id, id));
  await insertAuditLog({ actor, action: "UPDATE", module: "OUT Transactions", targetId: id, description: `Updated OUT transaction ID ${id}` });
}

export async function deleteOutTransaction(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const old = await db.select().from(outTransactions).where(eq(outTransactions.id, id)).limit(1);
  if (old[0]) {
    await db.update(products).set({ currentStock: sql`currentStock + ${old[0].quantity}` }).where(eq(products.id, old[0].productId));
  }
  await db.delete(outTransactions).where(eq(outTransactions.id, id));
  await insertAuditLog({ actor, action: "DELETE", module: "OUT Transactions", targetId: id, description: `Deleted OUT transaction ID ${id}` });
}

// ─── Stock Adjustments ────────────────────────────────────────────────────────

export async function listStockAdjustments() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(stockAdjustments).orderBy(desc(stockAdjustments.createdAt));
}

export async function createStockAdjustment(data: InsertStockAdjustment, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  // Determine stock delta based on adjustment type
  const increaseTypes = ["Add Stock", "Correction"];
  const decreaseTypes = ["Reduce Stock", "Damage", "Lost", "Spoiled"];
  const adjType = data.adjustmentType ?? "Add Stock";
  let stockDelta = data.quantity;
  if (decreaseTypes.includes(adjType)) stockDelta = -Math.abs(data.quantity);
  else if (increaseTypes.includes(adjType)) stockDelta = Math.abs(data.quantity);
  const [result] = await db.insert(stockAdjustments).values({ ...data, actor }).$returningId();
  await db.update(products).set({ currentStock: sql`currentStock + ${stockDelta}` }).where(eq(products.id, data.productId));
  await insertAuditLog({ actor, action: "CREATE", module: "Stock Adjustments", targetId: result.id, description: `Stock adjustment (${adjType}): qty ${data.quantity} for product ${data.productName ?? data.productId}, reason: ${data.reason}` });
  return result;
}

export async function deleteStockAdjustment(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const old = await db.select().from(stockAdjustments).where(eq(stockAdjustments.id, id)).limit(1);
  if (old[0]) {
    await db.update(products).set({ currentStock: sql`currentStock - ${old[0].quantity}` }).where(eq(products.id, old[0].productId));
  }
  await db.delete(stockAdjustments).where(eq(stockAdjustments.id, id));
  await insertAuditLog({ actor, action: "DELETE", module: "Stock Adjustments", targetId: id, description: `Deleted stock adjustment ID ${id}` });
}

// ─── Budget Setups ────────────────────────────────────────────────────────────

export async function listBudgetSetups() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(budgetSetups).orderBy(desc(budgetSetups.createdAt));
}

export async function createBudgetSetup(data: InsertBudgetSetup, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(budgetSetups).values({ ...data, actor }).$returningId();
  await insertAuditLog({ actor, action: "CREATE", module: "Budget Setup", targetId: result.id, description: `Created budget: ${data.category} / ${data.period} = ${data.allocatedAmount}` });
  return result;
}

export async function updateBudgetSetup(id: number, data: Partial<InsertBudgetSetup>, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(budgetSetups).set(data).where(eq(budgetSetups.id, id));
  await insertAuditLog({ actor, action: "UPDATE", module: "Budget Setup", targetId: id, description: `Updated budget setup ID ${id}` });
}

export async function deleteBudgetSetup(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(budgetSetups).where(eq(budgetSetups.id, id));
  await insertAuditLog({ actor, action: "DELETE", module: "Budget Setup", targetId: id, description: `Deleted budget setup ID ${id}` });
}

// ─── Budget Actuals ───────────────────────────────────────────────────────────

export async function listBudgetActuals(filters?: { period?: string }) {
  const db = await getDb();
  if (!db) return [];
  if (filters?.period) {
    return db.select().from(budgetActuals).where(eq(budgetActuals.period, filters.period)).orderBy(desc(budgetActuals.usageDate));
  }
  return db.select().from(budgetActuals).orderBy(desc(budgetActuals.usageDate));
}

export async function createBudgetActual(data: InsertBudgetActual, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const [result] = await db.insert(budgetActuals).values({ ...data, actor }).$returningId();
  await insertAuditLog({ actor, action: "CREATE", module: "Budget Actuals", targetId: result.id, description: `Actual usage: ${data.category} / ${data.period} = ${data.actualAmount}` });
  return result;
}

export async function updateBudgetActual(id: number, data: Partial<InsertBudgetActual>, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.update(budgetActuals).set(data).where(eq(budgetActuals.id, id));
  await insertAuditLog({ actor, action: "UPDATE", module: "Budget Actuals", targetId: id, description: `Updated budget actual ID ${id}` });
}

export async function deleteBudgetActual(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(budgetActuals).where(eq(budgetActuals.id, id));
  await insertAuditLog({ actor, action: "DELETE", module: "Budget Actuals", targetId: id, description: `Deleted budget actual ID ${id}` });
}

// ─── Dashboard KPIs ───────────────────────────────────────────────────────────

export async function getDashboardKPIs() {
  const db = await getDb();
  if (!db) return null;
  const [productStats] = await db.select({
    total: sql<number>`COUNT(*)`,
    lowStock: sql<number>`SUM(CASE WHEN currentStock <= lowStockThreshold THEN 1 ELSE 0 END)`,
    totalStock: sql<number>`SUM(currentStock)`,
  }).from(products);
  const [inStats] = await db.select({ total: sql<number>`COALESCE(SUM(quantity),0)` }).from(inTransactions);
  const [outStats] = await db.select({ total: sql<number>`COALESCE(SUM(quantity),0)` }).from(outTransactions);
  const [budgetStats] = await db.select({ total: sql<number>`COALESCE(SUM(allocatedAmount),0)` }).from(budgetSetups);
  const [actualStats] = await db.select({ total: sql<number>`COALESCE(SUM(actualAmount),0)` }).from(budgetActuals);
  const [[retailerStats], [scheduleStats], [weeklyScheduleStats], [overdueStats]] = await Promise.all([
    db.execute(sql`SELECT COUNT(*) as total FROM retailers WHERE status != 'Inactive'`),
    db.execute(sql`SELECT COUNT(*) as total FROM schedules`),
    db.execute(sql`SELECT COUNT(*) as total FROM schedules WHERE scheduleDate >= DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY) AND scheduleDate < DATE_ADD(DATE_SUB(CURDATE(), INTERVAL WEEKDAY(CURDATE()) DAY), INTERVAL 7 DAY)`),
    db.execute(sql`SELECT COUNT(*) as total FROM manufacturing_orders WHERE expectedCompletionDate < CURDATE() AND status NOT IN ('Completed', 'Received to Inventory', 'Cancelled')`),
  ]);
  return {
    totalProducts: Number(productStats?.total ?? 0),
    lowStockCount: Number(productStats?.lowStock ?? 0),
    totalStock: Number(productStats?.totalStock ?? 0),
    totalIn: Number(inStats?.total ?? 0),
    totalOut: Number(outStats?.total ?? 0),
    totalBudget: Number(budgetStats?.total ?? 0),
    budgetUsed: Number(actualStats?.total ?? 0),
    budgetRemaining: Number(budgetStats?.total ?? 0) - Number(actualStats?.total ?? 0),
    totalRetailers: Number((retailerStats as any)?.[0]?.total ?? 0),
    totalSchedules: Number((scheduleStats as any)?.[0]?.total ?? 0),
    scheduledThisWeek: Number((weeklyScheduleStats as any)?.[0]?.total ?? 0),
    overdueOrders: Number((overdueStats as any)?.[0]?.total ?? 0),
  };
}

// ─── Legacy OAuth compat (kept for template auth flow) ───────────────────────

export async function upsertUser(user: { openId: string; name?: string | null; email?: string | null; loginMethod?: string | null; lastSignedIn?: Date; role?: "admin" | "viewer" }) {
  const db = await getDb();
  if (!db) return;
  // no-op for local auth; OAuth users not used in this app
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  // openId stored in username field for local users
  const result = await db.select().from(users).where(eq(users.username, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ─── Dashboard Chart Data ─────────────────────────────────────────────────────
export async function getMonthlyTransactionTrend(dateFrom?: string, dateTo?: string) {
  const db = await getDb();
  if (!db) return [];
  const months: { month: string; in: number; out: number }[] = [];
  // Build list of months to query
  const start = dateFrom ? new Date(dateFrom) : (() => { const d = new Date(); d.setMonth(d.getMonth() - 5); d.setDate(1); return d; })();
  const end = dateTo ? new Date(dateTo) : new Date();
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
  while (cursor <= end) {
    const year = cursor.getFullYear();
    const month = cursor.getMonth() + 1;
    const label = cursor.toLocaleString("default", { month: "short", year: "2-digit" });
    const [inRow] = await db.select({ total: sql<number>`COALESCE(SUM(quantity),0)` })
      .from(inTransactions)
      .where(sql`YEAR(transactionDate) = ${year} AND MONTH(transactionDate) = ${month}`);
    const [outRow] = await db.select({ total: sql<number>`COALESCE(SUM(quantity),0)` })
      .from(outTransactions)
      .where(sql`YEAR(transactionDate) = ${year} AND MONTH(transactionDate) = ${month}`);
    months.push({ month: label, in: Number(inRow?.total ?? 0), out: Number(outRow?.total ?? 0) });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
}

export async function getBudgetByCategory() {
  const db = await getDb();
  if (!db) return [];
  const setups = await db.select({ category: budgetSetups.category, allocated: sql<number>`SUM(allocatedAmount)` })
    .from(budgetSetups).groupBy(budgetSetups.category);
  const actuals = await db.select({ category: budgetActuals.category, actual: sql<number>`SUM(actualAmount)` })
    .from(budgetActuals).groupBy(budgetActuals.category);
  const map = new Map<string, { category: string; budget: number; actual: number }>();
  setups.forEach(s => map.set(s.category, { category: s.category, budget: Number(s.allocated), actual: 0 }));
  actuals.forEach(a => {
    const existing = map.get(a.category) ?? { category: a.category, budget: 0, actual: 0 };
    existing.actual = Number(a.actual);
    map.set(a.category, existing);
  });
  return Array.from(map.values()).map(r => ({ ...r, remaining: r.budget - r.actual }));
}

export async function getLowStockByCategory() {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    category: products.category,
    count: sql<number>`COUNT(*)`,
  }).from(products)
    .where(sql`currentStock <= lowStockThreshold AND category IS NOT NULL`)
    .groupBy(products.category);
}

export async function getTopOutProducts(limit = 5) {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    productId: outTransactions.productId,
    name: products.name,
    sku: products.sku,
    total: sql<number>`SUM(${outTransactions.quantity})`,
  }).from(outTransactions)
    .innerJoin(products, eq(outTransactions.productId, products.id))
    .groupBy(outTransactions.productId, products.name, products.sku)
    .orderBy(sql`SUM(${outTransactions.quantity}) DESC`)
    .limit(limit);
}

export async function getTopLowStockProducts(limit = 5) {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: products.id,
    name: products.name,
    sku: products.sku,
    currentStock: products.currentStock,
    lowStockThreshold: products.lowStockThreshold,
    category: products.category,
  }).from(products)
    .where(sql`currentStock <= lowStockThreshold`)
    .orderBy(sql`currentStock ASC`)
    .limit(limit);
}

export async function getRecentTransactions(limit = 5) {
  const db = await getDb();
  if (!db) return { in: [], out: [] };
  const recentIn = await db.select({
    id: inTransactions.id,
    productName: products.name,
    sku: products.sku,
    quantity: inTransactions.quantity,
    transactionDate: inTransactions.transactionDate,
    actor: inTransactions.actor,
    location: inTransactions.location,
  }).from(inTransactions)
    .innerJoin(products, eq(inTransactions.productId, products.id))
    .orderBy(sql`${inTransactions.createdAt} DESC`)
    .limit(limit);
  const recentOut = await db.select({
    id: outTransactions.id,
    productName: products.name,
    sku: products.sku,
    quantity: outTransactions.quantity,
    transactionDate: outTransactions.transactionDate,
    actor: outTransactions.actor,
    location: outTransactions.location,
  }).from(outTransactions)
    .innerJoin(products, eq(outTransactions.productId, products.id))
    .orderBy(sql`${outTransactions.createdAt} DESC`)
    .limit(limit);
  return { in: recentIn, out: recentOut };
}

export async function globalSearch(query: string) {
  const db = await getDb();
  if (!db || !query.trim()) return { products: [], inTransactions: [], outTransactions: [], budgets: [] };
  const q = `%${query.trim()}%`;
  const [prods, inTxns, outTxns, budgets] = await Promise.all([
    db.select({ id: products.id, name: products.name, sku: products.sku, category: products.category, currentStock: products.currentStock })
      .from(products).where(sql`name LIKE ${q} OR sku LIKE ${q} OR category LIKE ${q}`).limit(10),
    db.select({ id: inTransactions.id, productId: inTransactions.productId, quantity: inTransactions.quantity, location: inTransactions.location, remarks: inTransactions.remarks, transactionDate: inTransactions.transactionDate })
      .from(inTransactions).where(sql`location LIKE ${q} OR remarks LIKE ${q}`).limit(5),
    db.select({ id: outTransactions.id, productId: outTransactions.productId, quantity: outTransactions.quantity, location: outTransactions.location, remarks: outTransactions.remarks, transactionDate: outTransactions.transactionDate })
      .from(outTransactions).where(sql`location LIKE ${q} OR remarks LIKE ${q}`).limit(5),
    db.select({ id: budgetSetups.id, category: budgetSetups.category, period: budgetSetups.period, allocatedAmount: budgetSetups.allocatedAmount })
      .from(budgetSetups).where(sql`category LIKE ${q} OR period LIKE ${q}`).limit(5),
  ]);
  return { products: prods, inTransactions: inTxns, outTransactions: outTxns, budgets };
}

// ─── Bulk Product Upload ──────────────────────────────────────────────────────
export async function bulkCreateOrUpdateProducts(
  rows: Array<{
    sku: string; name: string; category?: string; unit?: string;
    currentStock?: number; lowStockThreshold?: number; location?: string; remarks?: string;
  }>,
  mode: "add_new" | "update_existing" | "skip_duplicates",
  actor: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const results = { created: 0, updated: 0, skipped: 0, errors: [] as string[] };

  for (const row of rows) {
    try {
      const existing = await db.select({ id: products.id }).from(products).where(eq(products.sku, row.sku)).limit(1);
      if (existing.length > 0) {
        if (mode === "update_existing") {
          await db.update(products).set({
            name: row.name,
            category: row.category ?? null,
            unit: row.unit ?? null,
            currentStock: row.currentStock ?? 0,
            lowStockThreshold: row.lowStockThreshold ?? 10,
            updatedAt: new Date(),
          }).where(eq(products.sku, row.sku));
          await insertAuditLog({ actor, action: "UPDATE", module: "Products", targetId: existing[0].id, description: `Bulk updated product SKU: ${row.sku}` });
          results.updated++;
        } else {
          results.skipped++;
        }
      } else if (mode !== "update_existing") {
        const [inserted] = await db.insert(products).values({
          sku: row.sku,
          name: row.name,
          category: row.category ?? null,
          unit: row.unit ?? null,
          currentStock: row.currentStock ?? 0,
          lowStockThreshold: row.lowStockThreshold ?? 10,
          createdAt: new Date(),
          updatedAt: new Date(),
        }).$returningId();
        await insertAuditLog({ actor, action: "CREATE", module: "Products", targetId: (inserted as any)?.id ?? 0, description: `Bulk created product SKU: ${row.sku}` });
        results.created++;
      }
    } catch (e: any) {
      results.errors.push(`SKU ${row.sku}: ${e.message}`);
    }
  }
  return results;
}

// ─── Budget Categories ────────────────────────────────────────────────────────

export async function listBudgetCategories(activeOnly = false) {
  const db = await getDb();
  if (!db) return [];
  if (activeOnly) {
    const rows = await db.execute(sql`SELECT * FROM budget_categories WHERE isActive = 1 ORDER BY name ASC`);
    return (rows as any)[0] as any[];
  }
  const rows = await db.execute(sql`SELECT * FROM budget_categories ORDER BY isActive DESC, name ASC`);
  return (rows as any)[0] as any[];
}

export async function createBudgetCategory(name: string, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existing = await db.execute(sql`SELECT id FROM budget_categories WHERE name = ${name} LIMIT 1`);
  if (((existing as any)[0] as any[]).length > 0) throw new Error("Category name already exists");
  const result = await db.execute(sql`INSERT INTO budget_categories (name, isActive) VALUES (${name}, 1)`);
  const id = ((result as any)[0] as any).insertId;
  await insertAuditLog({ actor, action: "CREATE", module: "Budget Category", targetId: id, description: `Created budget category: ${name}` });
  return id;
}

export async function updateBudgetCategory(id: number, name: string, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const dup = await db.execute(sql`SELECT id FROM budget_categories WHERE name = ${name} AND id != ${id} LIMIT 1`);
  if (((dup as any)[0] as any[]).length > 0) throw new Error("Category name already exists");
  await db.execute(sql`UPDATE budget_categories SET name = ${name} WHERE id = ${id}`);
  await insertAuditLog({ actor, action: "UPDATE", module: "Budget Category", targetId: id, description: `Updated budget category to: ${name}` });
}

export async function toggleBudgetCategory(id: number, isActive: boolean, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const val = isActive ? 1 : 0;
  await db.execute(sql`UPDATE budget_categories SET isActive = ${val} WHERE id = ${id}`);
  await insertAuditLog({ actor, action: "UPDATE", module: "Budget Category", targetId: id, description: `${isActive ? "Activated" : "Deactivated"} budget category id: ${id}` });
}

export async function deleteBudgetCategory(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const usedSetup = await db.execute(sql`SELECT id FROM budget_setups WHERE categoryId = ${id} LIMIT 1`);
  const usedActual = await db.execute(sql`SELECT id FROM budget_actuals WHERE categoryId = ${id} LIMIT 1`);
  if (((usedSetup as any)[0] as any[]).length > 0 || ((usedActual as any)[0] as any[]).length > 0) {
    throw new Error("CATEGORY_IN_USE");
  }
  const rowResult = await db.execute(sql`SELECT name FROM budget_categories WHERE id = ${id}`);
  const catName = (((rowResult as any)[0] as any[])[0] as any)?.name ?? id;
  await db.execute(sql`DELETE FROM budget_categories WHERE id = ${id}`);
  await insertAuditLog({ actor, action: "DELETE", module: "Budget Category", targetId: id, description: `Deleted budget category: ${catName}` });
}

// ─── Retailers ────────────────────────────────────────────────────────────────

export async function listRetailers(search?: string, status?: string) {
  const db = await getDb();
  if (!db) return [];
  let q = sql`SELECT * FROM retailers WHERE 1=1`;
  if (search) q = sql`${q} AND (name LIKE ${`%${search}%`} OR code LIKE ${`%${search}%`})`;
  if (status) q = sql`${q} AND status = ${status}`;
  q = sql`${q} ORDER BY createdAt DESC`;
  const rows = await db.execute(q);
  return (rows as any)[0] as any[];
}

export async function createRetailer(data: any, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const result = await db.execute(sql`
    INSERT INTO retailers (name, code, contactPerson, phone, email, location, category, status,
      shelfInstallDate, rackFrom, rack60, rack120, rack180, rackWidth, rackHeight,
      lightBoxStatus, lightBoxRemark, lightBox60, lightBox120,
      canopy60, canopy120, canopy180, canopyWidth, canopyHeight, canopyStatus, notes, actor)
    VALUES (${data.name}, ${data.code ?? null}, ${data.contactPerson ?? null}, ${data.phone ?? null},
            ${data.email ?? null}, ${data.location ?? null}, ${data.category ?? null},
            ${data.status ?? "active"}, ${data.shelfInstallDate ?? null}, ${data.rackFrom ?? null},
            ${data.rack60 ?? 0}, ${data.rack120 ?? 0}, ${data.rack180 ?? 0},
            ${data.rackWidth ?? null}, ${data.rackHeight ?? null},
            ${data.lightBoxStatus ?? "No"}, ${data.lightBoxRemark ?? null},
            ${data.lightBox60 ?? 0}, ${data.lightBox120 ?? 0},
            ${data.canopy60 ?? 0}, ${data.canopy120 ?? 0}, ${data.canopy180 ?? 0},
            ${data.canopyWidth ?? null}, ${data.canopyHeight ?? null},
            ${data.canopyStatus ?? "None"}, ${data.notes ?? null}, ${actor})
  `);
  const id = ((result as any)[0] as any).insertId;
  await insertAuditLog({ actor, action: "CREATE", module: "Retailer", targetId: id, description: `Created retailer: ${data.name}` });
  return id;
}

export async function updateRetailer(id: number, data: any, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.execute(sql`
    UPDATE retailers SET name=${data.name}, code=${data.code ?? null},
    contactPerson=${data.contactPerson ?? null}, phone=${data.phone ?? null},
    email=${data.email ?? null}, location=${data.location ?? null}, category=${data.category ?? null},
    status=${data.status ?? "active"}, shelfInstallDate=${data.shelfInstallDate ?? null},
    rackFrom=${data.rackFrom ?? null},
    rack60=${data.rack60 ?? 0}, rack120=${data.rack120 ?? 0}, rack180=${data.rack180 ?? 0},
    rackWidth=${data.rackWidth ?? null}, rackHeight=${data.rackHeight ?? null},
    lightBoxStatus=${data.lightBoxStatus ?? "No"}, lightBoxRemark=${data.lightBoxRemark ?? null},
    lightBox60=${data.lightBox60 ?? 0}, lightBox120=${data.lightBox120 ?? 0},
    canopy60=${data.canopy60 ?? 0}, canopy120=${data.canopy120 ?? 0}, canopy180=${data.canopy180 ?? 0},
    canopyWidth=${data.canopyWidth ?? null}, canopyHeight=${data.canopyHeight ?? null},
    canopyStatus=${data.canopyStatus ?? "None"}, notes=${data.notes ?? null}, actor=${actor}
    WHERE id=${id}
  `);
  await insertAuditLog({ actor, action: "UPDATE", module: "Retailer", targetId: id, description: `Updated retailer: ${data.name}` });
}

export async function deleteRetailer(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const rowResult = await db.execute(sql`SELECT name FROM retailers WHERE id = ${id}`);
  const name = (((rowResult as any)[0] as any[])[0] as any)?.name ?? id;
  await db.execute(sql`DELETE FROM retailers WHERE id = ${id}`);
  await insertAuditLog({ actor, action: "DELETE", module: "Retailer", targetId: id, description: `Deleted retailer: ${name}` });
}

// ─── Schedules ────────────────────────────────────────────────────────────────

export async function listSchedules(filters?: { search?: string; status?: string; priority?: string; taskType?: string; dateFrom?: string; dateTo?: string }) {
  const db = await getDb();
  if (!db) return [];
  let q = sql`SELECT * FROM schedules WHERE 1=1`;
  if (filters?.search) {
    const s = `%${filters.search}%`;
    q = sql`${q} AND (retailerName LIKE ${s} OR retailerCode LIKE ${s} OR taskType LIKE ${s} OR assignedStaff LIKE ${s} OR location LIKE ${s})`;
  }
  if (filters?.status) q = sql`${q} AND status = ${filters.status}`;
  if (filters?.priority) q = sql`${q} AND priority = ${filters.priority}`;
  if (filters?.taskType) q = sql`${q} AND taskType = ${filters.taskType}`;
  if (filters?.dateFrom) q = sql`${q} AND scheduleDate >= ${filters.dateFrom}`;
  if (filters?.dateTo) q = sql`${q} AND scheduleDate <= ${filters.dateTo}`;
  q = sql`${q} ORDER BY scheduleDate ASC, startTime ASC`;
  const rows = await db.execute(q);
  return (rows as any)[0] as any[];
}

export async function getScheduleSummary() {
  const db = await getDb();
  if (!db) return { today: 0, upcoming: 0, completedThisWeek: 0, overdue: 0, cancelled: 0 };
  const today = new Date().toISOString().split("T")[0];
  const d = new Date();
  const weekStart = new Date(d); weekStart.setDate(d.getDate() - d.getDay());
  const weekEnd = new Date(d); weekEnd.setDate(d.getDate() + (6 - d.getDay()));
  const ws = weekStart.toISOString().split("T")[0];
  const we = weekEnd.toISOString().split("T")[0];
  const result = await db.execute(sql`
    SELECT
      SUM(scheduleDate = ${today} AND status NOT IN ('Cancelled','Completed')) as todayCount,
      SUM(scheduleDate > ${today} AND status NOT IN ('Cancelled','Completed')) as upcomingCount,
      SUM(scheduleDate BETWEEN ${ws} AND ${we} AND status = 'Completed') as completedWeek,
      SUM(scheduleDate < ${today} AND status NOT IN ('Completed','Cancelled')) as overdueCount,
      SUM(status = 'Cancelled') as cancelledCount
    FROM schedules
  `);
  const r = (((result as any)[0] as any[])[0] as any) ?? {};
  return {
    today: Number(r.todayCount ?? 0),
    upcoming: Number(r.upcomingCount ?? 0),
    completedThisWeek: Number(r.completedWeek ?? 0),
    overdue: Number(r.overdueCount ?? 0),
    cancelled: Number(r.cancelledCount ?? 0),
  };
}

export async function createSchedule(data: any, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const result = await db.execute(sql`
    INSERT INTO schedules (retailerId, retailerName, retailerCode, contactPerson, contactNumber, location, mapLink,
      taskType, scheduleDate, startTime, endTime, assignedStaff, priority, status,
      rackType, rackSize, quantity, lightBoxRequired, canopyRequired, remarks,
      beforePhoto, afterPhoto, completionRemarks, reminderAt, reminderNote)
    VALUES (${data.retailerId ?? null}, ${data.retailerName ?? null}, ${data.retailerCode ?? null},
            ${data.contactPerson ?? null}, ${data.contactNumber ?? null}, ${data.location ?? null}, ${data.mapLink ?? null},
            ${data.taskType ?? null}, ${data.scheduleDate ?? null}, ${data.startTime ?? null}, ${data.endTime ?? null},
            ${data.assignedStaff ?? null}, ${data.priority ?? "Medium"}, ${data.status ?? "Planned"},
            ${data.rackType ?? null}, ${data.rackSize ?? null}, ${data.quantity ?? null},
            ${data.lightBoxRequired ? 1 : 0}, ${data.canopyRequired ? 1 : 0}, ${data.remarks ?? null},
            ${data.beforePhoto ?? null}, ${data.afterPhoto ?? null}, ${data.completionRemarks ?? null},
            ${data.reminderAt ?? null}, ${data.reminderNote ?? null})
  `);
  const id = ((result as any)[0] as any).insertId;
  await insertAuditLog({ actor, action: "CREATE", module: "Retailer Scheduling", targetId: id, description: `Scheduled ${data.taskType ?? "task"} for ${data.retailerName ?? "retailer"} on ${data.scheduleDate}` });
  return id;
}

export async function updateSchedule(id: number, data: any, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.execute(sql`
    UPDATE schedules SET retailerId=${data.retailerId ?? null}, retailerName=${data.retailerName ?? null},
    retailerCode=${data.retailerCode ?? null}, contactPerson=${data.contactPerson ?? null},
    contactNumber=${data.contactNumber ?? null}, location=${data.location ?? null}, mapLink=${data.mapLink ?? null},
    taskType=${data.taskType ?? null}, scheduleDate=${data.scheduleDate ?? null},
    startTime=${data.startTime ?? null}, endTime=${data.endTime ?? null},
    assignedStaff=${data.assignedStaff ?? null}, priority=${data.priority ?? "Medium"}, status=${data.status ?? "Planned"},
    rackType=${data.rackType ?? null}, rackSize=${data.rackSize ?? null}, quantity=${data.quantity ?? null},
    lightBoxRequired=${data.lightBoxRequired ? 1 : 0}, canopyRequired=${data.canopyRequired ? 1 : 0},
    remarks=${data.remarks ?? null}, beforePhoto=${data.beforePhoto ?? null}, afterPhoto=${data.afterPhoto ?? null},
    completionRemarks=${data.completionRemarks ?? null}, reminderAt=${data.reminderAt ?? null},
    reminderNote=${data.reminderNote ?? null} WHERE id=${id}
  `);
  await insertAuditLog({ actor, action: "UPDATE", module: "Retailer Scheduling", targetId: id, description: `Updated schedule id ${id}: ${data.taskType ?? ""} for ${data.retailerName ?? ""}` });
}

export async function deleteSchedule(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const rowResult = await db.execute(sql`SELECT retailerName, taskType FROM schedules WHERE id = ${id}`);
  const r = (((rowResult as any)[0] as any[])[0] as any) ?? {};
  await db.execute(sql`DELETE FROM schedules WHERE id = ${id}`);
  await insertAuditLog({ actor, action: "DELETE", module: "Retailer Scheduling", targetId: id, description: `Deleted schedule: ${r.taskType ?? ""} for ${r.retailerName ?? ""}` });
}

export async function logBudgetExport(actor: string, role: string, period: string, format: string, category: string, remarks?: string) {
  const db = await getDb();
  if (!db) return;
  const description = `Budget Report exported — Period: ${period}, Format: ${format}, Category: ${category}${remarks ? `, Remarks: ${remarks}` : ""}`;
  await db.execute(sql`
    INSERT INTO audit_logs (module, action, description, actor, createdAt)
    VALUES ('Budget Report', 'EXPORT', ${description}, ${actor}, NOW())
  `);
}

// ─── Manufacturing Orders ─────────────────────────────────────────────────────
export async function listManufacturingOrders(filters?: { search?: string; status?: string; priority?: string; contractor?: string; dateFrom?: string; dateTo?: string }) {
  const db = await getDb();
  if (!db) return [];
  let q = sql`SELECT * FROM manufacturing_orders WHERE 1=1`;
  if (filters?.search) {
    const s = `%${filters.search}%`;
    q = sql`${q} AND (orderCode LIKE ${s} OR contractorName LIKE ${s} OR productName LIKE ${s} OR sku LIKE ${s})`;
  }
  if (filters?.status) q = sql`${q} AND status = ${filters.status}`;
  if (filters?.priority) q = sql`${q} AND priority = ${filters.priority}`;
  if (filters?.contractor) q = sql`${q} AND contractorName LIKE ${`%${filters.contractor}%`}`;
  if (filters?.dateFrom) q = sql`${q} AND orderDate >= ${filters.dateFrom}`;
  if (filters?.dateTo) q = sql`${q} AND orderDate <= ${filters.dateTo}`;
  q = sql`${q} ORDER BY createdAt DESC`;
  const rows = await db.execute(q);
  return (rows as any)[0] as any[];
}

export async function getManufacturingOrderSummary() {
  const db = await getDb();
  if (!db) return { openOrders: 0, inProduction: 0, completedPendingReceive: 0, totalCost: 0 };
  const [openRes] = await db.execute(sql`SELECT COUNT(*) as total FROM manufacturing_orders WHERE status IN ('Draft','Ordered')`);
  const [inProdRes] = await db.execute(sql`SELECT COUNT(*) as total FROM manufacturing_orders WHERE status = 'In Production'`);
  const [completedRes] = await db.execute(sql`SELECT COUNT(*) as total FROM manufacturing_orders WHERE status IN ('Completed','Partially Completed')`);
  const [costRes] = await db.execute(sql`SELECT COALESCE(SUM(totalCost),0) as total FROM manufacturing_orders WHERE status != 'Cancelled'`);
  return {
    openOrders: Number(((openRes as any)[0] as any)?.total ?? 0),
    inProduction: Number(((inProdRes as any)[0] as any)?.total ?? 0),
    completedPendingReceive: Number(((completedRes as any)[0] as any)?.total ?? 0),
    totalCost: Number(((costRes as any)[0] as any)?.total ?? 0),
  };
}

export async function createManufacturingOrder(data: any, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const totalCost = (Number(data.qtyOrdered ?? 0) * Number(data.unitCost ?? 0)).toFixed(2);
  const result = await db.execute(sql`
    INSERT INTO manufacturing_orders (orderCode, contractorName, contactPerson, contactNumber, orderDate,
      expectedCompletionDate, actualCompletionDate, productId, productName, sku, category, unit,
      qtyOrdered, qtyCompleted, qtyReceived, unitCost, totalCost, status, priority, remarks, actor)
    VALUES (${data.orderCode}, ${data.contractorName}, ${data.contactPerson ?? null}, ${data.contactNumber ?? null},
      ${data.orderDate}, ${data.expectedCompletionDate ?? null}, ${data.actualCompletionDate ?? null},
      ${data.productId}, ${data.productName}, ${data.sku ?? null}, ${data.category ?? null}, ${data.unit ?? null},
      ${data.qtyOrdered ?? 0}, ${data.qtyCompleted ?? 0}, ${data.qtyReceived ?? 0},
      ${data.unitCost ?? 0}, ${totalCost}, ${data.status ?? "Draft"}, ${data.priority ?? "Medium"},
      ${data.remarks ?? null}, ${actor})
  `);
  const id = ((result as any)[0] as any).insertId;
  await insertAuditLog({ actor, action: "CREATE", module: "Manufacturing Orders", targetId: id, description: `Created order ${data.orderCode}: ${data.productName} x${data.qtyOrdered} from ${data.contractorName}` });
  return id;
}

export async function updateManufacturingOrder(id: number, data: any, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const totalCost = (Number(data.qtyOrdered ?? 0) * Number(data.unitCost ?? 0)).toFixed(2);
  await db.execute(sql`
    UPDATE manufacturing_orders SET
      orderCode=${data.orderCode}, contractorName=${data.contractorName},
      contactPerson=${data.contactPerson ?? null}, contactNumber=${data.contactNumber ?? null},
      orderDate=${data.orderDate}, expectedCompletionDate=${data.expectedCompletionDate ?? null},
      actualCompletionDate=${data.actualCompletionDate ?? null},
      productId=${data.productId}, productName=${data.productName}, sku=${data.sku ?? null},
      category=${data.category ?? null}, unit=${data.unit ?? null},
      qtyOrdered=${data.qtyOrdered ?? 0}, qtyCompleted=${data.qtyCompleted ?? 0},
      unitCost=${data.unitCost ?? 0}, totalCost=${totalCost},
      status=${data.status ?? "Draft"}, priority=${data.priority ?? "Medium"},
      remarks=${data.remarks ?? null}, actor=${actor}
    WHERE id=${id}
  `);
  await insertAuditLog({ actor, action: "UPDATE", module: "Manufacturing Orders", targetId: id, description: `Updated order ${data.orderCode}: ${data.productName} status=${data.status}` });
}

export async function deleteManufacturingOrder(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const rowResult = await db.execute(sql`SELECT orderCode, productName FROM manufacturing_orders WHERE id = ${id}`);
  const r = (((rowResult as any)[0] as any[])[0] as any) ?? {};
  await db.execute(sql`DELETE FROM manufacturing_orders WHERE id = ${id}`);
  await insertAuditLog({ actor, action: "DELETE", module: "Manufacturing Orders", targetId: id, description: `Deleted order ${r.orderCode ?? id}: ${r.productName ?? ""}` });
}

export async function receiveManufacturingOrder(id: number, qty: number, location: string, remark: string, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  // Get order info
  const orderResult = await db.execute(sql`SELECT * FROM manufacturing_orders WHERE id = ${id}`);
  const order = (((orderResult as any)[0] as any[])[0] as any);
  if (!order) throw new Error("Order not found");
  const remaining = Number(order.qtyCompleted) - Number(order.qtyReceived);
  if (qty > remaining) throw new Error(`Cannot receive more than remaining (${remaining})`);
  // Update product stock (column is currentStock)
  await db.execute(sql`UPDATE products SET currentStock = currentStock + ${qty} WHERE id = ${order.productId}`);
  // Create IN transaction
  const today = new Date().toISOString().split("T")[0];
  await db.execute(sql`
    INSERT INTO in_transactions (productId, productName, sku, quantity, location, source, date, remarks, actor)
    VALUES (${order.productId}, ${order.productName}, ${order.sku ?? ""}, ${qty}, ${location ?? ""},
      ${"Manufacturing"}, ${today}, ${remark ?? `Received from order ${order.orderCode}`}, ${actor})
  `);
  // Update qtyReceived and status
  const newQtyReceived = Number(order.qtyReceived) + qty;
  const newStatus = newQtyReceived >= Number(order.qtyOrdered) ? "Received to Inventory" : "Partially Completed";
  await db.execute(sql`
    UPDATE manufacturing_orders SET qtyReceived=${newQtyReceived}, status=${newStatus} WHERE id=${id}
  `);
  await insertAuditLog({ actor, action: "RECEIVE", module: "Manufacturing Orders", targetId: id, description: `Received ${qty} units for order ${order.orderCode}: ${order.productName} → stock updated` });
  return { newQtyReceived, newStatus };
}

export async function getManufacturingOrderReport(filters?: { period?: string; dateFrom?: string; dateTo?: string }) {
  const db = await getDb();
  if (!db) return { orders: [], totals: { totalOrders: 0, totalQty: 0, totalReceived: 0, totalCost: 0 } };
  let q = sql`SELECT * FROM manufacturing_orders WHERE 1=1`;
  if (filters?.dateFrom) q = sql`${q} AND orderDate >= ${filters.dateFrom}`;
  if (filters?.dateTo) q = sql`${q} AND orderDate <= ${filters.dateTo}`;
  q = sql`${q} ORDER BY orderDate DESC`;
  const rows = await db.execute(q);
  const orders = (rows as any)[0] as any[];
  const totals = {
    totalOrders: orders.length,
    totalQty: orders.reduce((s: number, r: any) => s + Number(r.qtyOrdered ?? 0), 0),
    totalReceived: orders.reduce((s: number, r: any) => s + Number(r.qtyReceived ?? 0), 0),
    totalCost: orders.reduce((s: number, r: any) => s + Number(r.totalCost ?? 0), 0),
  };
  return { orders, totals };
}

// ─── Roles & Permissions ──────────────────────────────────────────────────────
const ALL_MODULES = [
  "Products", "IN Transactions", "OUT Transactions", "Stock Adjustments",
  "Retailers", "Retailer Scheduling", "Schedule Requests",
  "Manufacturing Orders", "Budget Planning", "Record Tracker", "Reports"
];

export async function listRoles() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.execute(sql`SELECT * FROM roles ORDER BY name ASC`);
  return (rows as any)[0] as any[];
}

export async function createRole(data: { name: string; description?: string }, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const result = await db.execute(sql`
    INSERT INTO roles (name, description, isActive) VALUES (${data.name}, ${data.description ?? null}, 1)
  `);
  const id = ((result as any)[0] as any).insertId;
  // Create default permissions for all modules
  for (const mod of ALL_MODULES) {
    await db.execute(sql`
      INSERT INTO role_permissions (roleId, module, canView, canCreate, canEdit, canDelete, canExport, canApprove)
      VALUES (${id}, ${mod}, 0, 0, 0, 0, 0, 0)
    `);
  }
  await insertAuditLog({ actor, action: "CREATE", module: "User Management", targetId: id, description: `Created role: ${data.name}` });
  return id;
}

export async function updateRole(id: number, data: { name: string; description?: string; isActive?: number }, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.execute(sql`
    UPDATE roles SET name=${data.name}, description=${data.description ?? null}, isActive=${data.isActive ?? 1} WHERE id=${id}
  `);
  await insertAuditLog({ actor, action: "UPDATE", module: "User Management", targetId: id, description: `Updated role: ${data.name}` });
}

export async function deleteRole(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const rowResult = await db.execute(sql`SELECT name FROM roles WHERE id = ${id}`);
  const name = (((rowResult as any)[0] as any[])[0] as any)?.name ?? id;
  await db.execute(sql`DELETE FROM role_permissions WHERE roleId = ${id}`);
  await db.execute(sql`DELETE FROM roles WHERE id = ${id}`);
  await insertAuditLog({ actor, action: "DELETE", module: "User Management", targetId: id, description: `Deleted role: ${name}` });
}

export async function getRolePermissions(roleId: number) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.execute(sql`SELECT * FROM role_permissions WHERE roleId = ${roleId} ORDER BY module ASC`);
  return (rows as any)[0] as any[];
}

export async function upsertRolePermission(data: {
  roleId: number; module: string;
  canView: number; canCreate: number; canEdit: number; canDelete: number; canExport: number; canApprove: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const existing = await db.execute(sql`SELECT id FROM role_permissions WHERE roleId=${data.roleId} AND module=${data.module}`);
  const rows = (existing as any)[0] as any[];
  if (rows.length > 0) {
    await db.execute(sql`
      UPDATE role_permissions SET canView=${data.canView}, canCreate=${data.canCreate}, canEdit=${data.canEdit},
      canDelete=${data.canDelete}, canExport=${data.canExport}, canApprove=${data.canApprove}
      WHERE roleId=${data.roleId} AND module=${data.module}
    `);
  } else {
    await db.execute(sql`
      INSERT INTO role_permissions (roleId, module, canView, canCreate, canEdit, canDelete, canExport, canApprove)
      VALUES (${data.roleId}, ${data.module}, ${data.canView}, ${data.canCreate}, ${data.canEdit}, ${data.canDelete}, ${data.canExport}, ${data.canApprove})
    `);
  }
}

// ─── Users Management (extended) ─────────────────────────────────────────────
export async function listUsersExtended() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.execute(sql`SELECT id, name, email, username, role, status, createdAt, lastSignedIn FROM users ORDER BY createdAt DESC`);
  return (rows as any)[0] as any[];
}

export async function updateUserRoleWithAudit(id: number, role: string, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.execute(sql`UPDATE users SET role=${role} WHERE id=${id}`);
  await insertAuditLog({ actor, action: "UPDATE", module: "User Management", targetId: id, description: `Changed user role to: ${role}` });
}

export async function updateUserStatusWithAudit(id: number, status: string, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.execute(sql`UPDATE users SET status=${status} WHERE id=${id}`);
  await insertAuditLog({ actor, action: "UPDATE", module: "User Management", targetId: id, description: `Changed user status to: ${status}` });
}

// ─── Schedule Requests ────────────────────────────────────────────────────────
export async function listScheduleRequests(filters?: { status?: string; search?: string }) {
  const db = await getDb();
  if (!db) return [];
  let q = sql`SELECT * FROM schedule_requests WHERE 1=1`;
  if (filters?.status) q = sql`${q} AND status = ${filters.status}`;
  if (filters?.search) {
    const s = `%${filters.search}%`;
    q = sql`${q} AND (retailerName LIKE ${s} OR requestedBy LIKE ${s} OR requestCode LIKE ${s})`;
  }
  q = sql`${q} ORDER BY createdAt DESC`;
  const rows = await db.execute(q);
  return (rows as any)[0] as any[];
}

export async function createScheduleRequest(data: any, userId: number, username: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  const code = `REQ-${Date.now().toString().slice(-6)}`;
  const result = await db.execute(sql`
    INSERT INTO schedule_requests (requestCode, retailerName, rackType, serviceType, serviceTypeOther,
      preferredDate, preferredTime, remark, requestedBy, requestedByUserId, status)
    VALUES (${code}, ${data.retailerName ?? null}, ${data.rackType ?? null}, ${data.serviceType ?? null},
      ${data.serviceTypeOther ?? null}, ${data.preferredDate ?? null}, ${data.preferredTime ?? null},
      ${data.remark ?? null}, ${username}, ${userId}, 'Pending')
  `);
  const id = ((result as any)[0] as any).insertId;
  await insertAuditLog({ actor: username, action: "CREATE", module: "Schedule Requests", targetId: id, description: `Created schedule request ${code} for ${data.retailerName ?? "unknown"}` });
  return id;
}

export async function updateScheduleRequestStatus(id: number, status: string, reviewNote: string | null, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.execute(sql`
    UPDATE schedule_requests SET status=${status}, reviewedBy=${actor}, reviewNote=${reviewNote ?? null} WHERE id=${id}
  `);
  await insertAuditLog({ actor, action: "UPDATE", module: "Schedule Requests", targetId: id, description: `Updated request status to: ${status}` });
}

export async function deleteScheduleRequest(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("DB unavailable");
  await db.execute(sql`DELETE FROM schedule_requests WHERE id=${id}`);
  await insertAuditLog({ actor, action: "DELETE", module: "Schedule Requests", targetId: id, description: `Deleted schedule request #${id}` });
}

// ─── Product Locations ────────────────────────────────────────────────────────
export async function listProductLocations(productId?: number) {
  const db = await getDb();
  if (!db) return [];
  if (productId !== undefined) {
    return db.select().from(productLocations).where(eq(productLocations.productId, productId));
  }
  return db.select().from(productLocations);
}

export async function upsertProductLocation(
  data: { productId: number; locationName: string; quantity: number; remarks?: string; locationType?: string; retailerId?: number },
  actor: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  const locType = data.locationType ?? 'Warehouse';
  const retId = data.retailerId ?? null;
  await db.execute(
    sql`INSERT INTO product_locations (productId, locationName, quantity, remarks, location_type, retailer_id)
        VALUES (${data.productId}, ${data.locationName}, ${data.quantity}, ${data.remarks ?? null}, ${locType}, ${retId})
        ON DUPLICATE KEY UPDATE quantity = ${data.quantity}, remarks = ${data.remarks ?? null}, location_type = ${locType}, retailer_id = ${retId}`
  );
  await insertAuditLog({
    actor, action: "UPDATE", module: "Products", targetId: data.productId,
    description: `Set location "${data.locationName}" qty=${data.quantity} type=${locType} for product ID ${data.productId}`,
  });
}
export async function getProductActivitySummary(productId: number) {
  const db = await getDb();
  if (!db) return { totalIn: 0, totalOut: 0, netAdjustments: 0 };
  const [[inRow], [outRow], [adjRow]] = await Promise.all([
    db.execute(sql`SELECT COALESCE(SUM(quantity),0) as total FROM in_transactions WHERE productId = ${productId}`),
    db.execute(sql`SELECT COALESCE(SUM(quantity),0) as total FROM out_transactions WHERE productId = ${productId}`),
    db.execute(sql`SELECT COALESCE(SUM(CASE WHEN adjustmentType='Add' THEN adjustmentQty WHEN adjustmentType='Remove' THEN -adjustmentQty ELSE 0 END),0) as total FROM stock_adjustments WHERE productId = ${productId}`),
  ]);
  return {
    totalIn: Number((inRow as any)?.[0]?.total ?? 0),
    totalOut: Number((outRow as any)?.[0]?.total ?? 0),
    netAdjustments: Number((adjRow as any)?.[0]?.total ?? 0),
  };
}
export async function getProductRecentActivity(productId: number, limit = 5) {
  const db = await getDb();
  if (!db) return [];
  const result = await db.execute(sql`
    SELECT 'in' as type, quantity, location, remarks, transactionDate as date FROM in_transactions WHERE productId = ${productId}
    UNION ALL
    SELECT 'out' as type, quantity, location, remarks, transactionDate as date FROM out_transactions WHERE productId = ${productId}
    UNION ALL
    SELECT adjustmentType as type, adjustmentQty as quantity, NULL as location, remarks, createdAt as date FROM stock_adjustments WHERE productId = ${productId}
    ORDER BY date DESC LIMIT ${limit}
  `);
  const rows = (result as unknown as any[][])[0] ?? [];
  return (rows as any[]).map(r => ({
    type: r.type === 'in' ? 'in' : r.type === 'out' ? 'out' : 'adjustment',
    quantity: Number(r.quantity ?? 0),
    location: r.location ?? null,
    remarks: r.remarks ?? null,
    date: r.date,
  }));
}
export async function listProductsByLocation(filter: { locationType?: string; locationName?: string; retailerId?: number }) {
  const db = await getDb();
  if (!db) return [];
  let query = sql`
    SELECT p.*, COALESCE(SUM(pl.quantity),0) as allocatedStock
    FROM products p
    INNER JOIN product_locations pl ON pl.productId = p.id
    WHERE 1=1
  `;
  if (filter.locationType) query = sql`${query} AND pl.location_type = ${filter.locationType}`;
  if (filter.locationName) query = sql`${query} AND pl.locationName LIKE ${`%${filter.locationName}%`}`;
  if (filter.retailerId) query = sql`${query} AND pl.retailer_id = ${filter.retailerId}`;
  query = sql`${query} GROUP BY p.id`;
  const queryResult = await db.execute(query);
  const rows = (queryResult as unknown as any[][])[0] ?? [];
  return (rows as any[]).map(r => ({ ...r, allocatedStock: Number(r.allocatedStock ?? 0) }));
}

export async function deleteProductLocation(id: number, actor: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await db.delete(productLocations).where(eq(productLocations.id, id));
  await insertAuditLog({ actor, action: "DELETE", module: "Products", targetId: id, description: `Deleted product location ID ${id}` });
}
