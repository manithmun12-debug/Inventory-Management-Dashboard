import {
  int, mysqlEnum, mysqlTable, text, timestamp, varchar,
  decimal, date, uniqueIndex, tinyint, datetime
} from "drizzle-orm/mysql-core";

// ─── Users ────────────────────────────────────────────────────────────────────
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  username: varchar("username", { length: 64 }).unique(),
  password: varchar("password", { length: 255 }),
  name: text("name"),
  role: mysqlEnum("role", ["admin", "viewer"]).default("viewer").notNull(),
  status: mysqlEnum("status", ["active", "inactive"]).default("active").notNull(),
  openId: varchar("openId", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ─── Products ─────────────────────────────────────────────────────────────────
export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),
  sku: varchar("sku", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  category: varchar("category", { length: 128 }),
  unit: varchar("unit", { length: 32 }),
  currentStock: int("currentStock").default(0).notNull(),
  lowStockThreshold: int("lowStockThreshold").default(10).notNull(),
  imageUrl: text("imageUrl"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

// ─── IN Transactions ──────────────────────────────────────────────────────────
export const inTransactions = mysqlTable("in_transactions", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  quantity: int("quantity").notNull(),
  transactionDate: date("transactionDate").notNull(),
  location: varchar("location", { length: 255 }),
  remarks: text("remarks"),
  actor: varchar("actor", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type InTransaction = typeof inTransactions.$inferSelect;
export type InsertInTransaction = typeof inTransactions.$inferInsert;

// ─── OUT Transactions ─────────────────────────────────────────────────────────
export const outTransactions = mysqlTable("out_transactions", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  quantity: int("quantity").notNull(),
  transactionDate: date("transactionDate").notNull(),
  location: varchar("location", { length: 255 }),
  remarks: text("remarks"),
  retailerName: varchar("retailerName", { length: 255 }),
  retailerLocation: varchar("retailerLocation", { length: 255 }),
  actor: varchar("actor", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type OutTransaction = typeof outTransactions.$inferSelect;
export type InsertOutTransaction = typeof outTransactions.$inferInsert;

// ─── Stock Adjustments ────────────────────────────────────────────────────────
export const stockAdjustments = mysqlTable("stock_adjustments", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  productName: varchar("productName", { length: 255 }),
  sku: varchar("sku", { length: 128 }),
  adjustmentType: varchar("adjustmentType", { length: 64 }).notNull().default("Add Stock"),
  quantity: int("quantity").notNull(),
  reason: varchar("reason", { length: 255 }),
  remarks: text("remarks"),
  date: date("date"),
  actor: varchar("actor", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type StockAdjustment = typeof stockAdjustments.$inferSelect;
export type InsertStockAdjustment = typeof stockAdjustments.$inferInsert;

// ─── Audit Logs ───────────────────────────────────────────────────────────────
export const auditLogs = mysqlTable("audit_logs", {
  id: int("id").autoincrement().primaryKey(),
  actor: varchar("actor", { length: 64 }),
  action: varchar("action", { length: 32 }).notNull(),
  module: varchar("module", { length: 64 }).notNull(),
  targetId: int("targetId"),
  description: text("description"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = typeof auditLogs.$inferInsert;

// ─── Offboarding Products ─────────────────────────────────────────────────────
export const offboardingProducts = mysqlTable("offboarding_products", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  quantity: int("quantity").notNull(),
  reason: varchar("reason", { length: 255 }),
  remarks: text("remarks"),
  actor: varchar("actor", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
export type OffboardingProduct = typeof offboardingProducts.$inferSelect;
export type InsertOffboardingProduct = typeof offboardingProducts.$inferInsert;

// ─── Budget Categories ────────────────────────────────────────────────────────
export const budgetCategories = mysqlTable("budget_categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 128 }).notNull(),
  isActive: tinyint("isActive").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (t) => ({
  nameIdx: uniqueIndex("budget_categories_name_idx").on(t.name),
}));
export type BudgetCategory = typeof budgetCategories.$inferSelect;
export type InsertBudgetCategory = typeof budgetCategories.$inferInsert;

// ─── Retailers ────────────────────────────────────────────────────────────────
// DB columns: id, name, code, status, shelfInstallDate, rackFrom, rack60, rack120, rack180,
//             lightBoxStatus, lightBoxRemark, canopy60, canopy120, canopy180, canopyStatus,
//             createdAt, updatedAt, contactPerson, phone, email, location, category, notes, actor
export const retailers = mysqlTable("retailers", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  code: varchar("code", { length: 64 }),
  contactPerson: varchar("contactPerson", { length: 128 }),
  phone: varchar("phone", { length: 32 }),
  email: varchar("email", { length: 255 }),
  location: text("location"),
  category: varchar("category", { length: 128 }),
  status: mysqlEnum("status", ["active", "inactive"]).default("active").notNull(),
  shelfInstallDate: date("shelfInstallDate"),
  rackFrom: varchar("rackFrom", { length: 128 }),
  rack60: int("rack60").default(0),
  rack120: int("rack120").default(0),
  rack180: int("rack180").default(0),
  rackWidth: varchar("rackWidth", { length: 32 }),
  rackHeight: varchar("rackHeight", { length: 32 }),
  lightBoxStatus: mysqlEnum("lightBoxStatus", ["Yes", "No"]).default("No"),
  lightBoxRemark: text("lightBoxRemark"),
  lightBox60: int("lightBox60").default(0),
  lightBox120: int("lightBox120").default(0),
  canopy60: int("canopy60").default(0),
  canopy120: int("canopy120").default(0),
  canopy180: int("canopy180").default(0),
  canopyWidth: varchar("canopyWidth", { length: 32 }),
  canopyHeight: varchar("canopyHeight", { length: 32 }),
  canopyStatus: mysqlEnum("canopyStatus", ["Installed", "Pending", "None"]).default("None"),
  notes: text("notes"),
  actor: varchar("actor", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type Retailer = typeof retailers.$inferSelect;
export type InsertRetailer = typeof retailers.$inferInsert;

// ─── Schedules ────────────────────────────────────────────────────────────────
// DB columns: id, retailerId, retailerName, retailerCode, contactPerson, contactNumber,
//             location, mapLink, taskType, scheduleDate, startTime, endTime, assignedStaff,
//             priority, status, rackType, rackSize, quantity, lightBoxRequired, canopyRequired,
//             remarks, beforePhoto, afterPhoto, completionRemarks, reminderAt, reminderNote,
//             createdAt, updatedAt
export const schedules = mysqlTable("schedules", {
  id: int("id").autoincrement().primaryKey(),
  retailerId: int("retailerId"),
  retailerName: varchar("retailerName", { length: 255 }),
  retailerCode: varchar("retailerCode", { length: 64 }),
  contactPerson: varchar("contactPerson", { length: 128 }),
  contactNumber: varchar("contactNumber", { length: 32 }),
  location: varchar("location", { length: 255 }),
  mapLink: text("mapLink"),
  taskType: varchar("taskType", { length: 64 }),
  scheduleDate: date("scheduleDate").notNull(),
  startTime: varchar("startTime", { length: 8 }),
  endTime: varchar("endTime", { length: 8 }),
  assignedStaff: varchar("assignedStaff", { length: 255 }),
  priority: mysqlEnum("priority", ["Low", "Medium", "High", "Urgent"]).default("Medium"),
  status: mysqlEnum("status", ["Scheduled", "In Progress", "Completed", "Cancelled", "Postponed"]).default("Scheduled").notNull(),
  rackType: varchar("rackType", { length: 64 }),
  rackSize: varchar("rackSize", { length: 64 }),
  quantity: int("quantity").default(0),
  lightBoxRequired: tinyint("lightBoxRequired").default(0),
  canopyRequired: tinyint("canopyRequired").default(0),
  remarks: text("remarks"),
  beforePhoto: text("beforePhoto"),
  afterPhoto: text("afterPhoto"),
  completionRemarks: text("completionRemarks"),
  reminderAt: datetime("reminderAt"),
  reminderNote: text("reminderNote"),
  actor: varchar("actor", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type Schedule = typeof schedules.$inferSelect;
export type InsertSchedule = typeof schedules.$inferInsert;

// ─── Budget Setups ────────────────────────────────────────────────────────────
export const budgetSetups = mysqlTable("budget_setups", {
  id: int("id").autoincrement().primaryKey(),
  category: varchar("category", { length: 128 }).notNull(),
  period: varchar("period", { length: 32 }).notNull(),
  allocatedAmount: decimal("allocatedAmount", { precision: 15, scale: 2 }).notNull(),
  notes: text("notes"),
  remarks: text("remarks"),
  status: varchar("status", { length: 32 }).default("Planned"),
  retailerId: int("retailerId"),
  scheduleId: int("scheduleId"),
  actor: varchar("actor", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type BudgetSetup = typeof budgetSetups.$inferSelect;
export type InsertBudgetSetup = typeof budgetSetups.$inferInsert;

// ─── Budget Actuals ───────────────────────────────────────────────────────────
export const budgetActuals = mysqlTable("budget_actuals", {
  id: int("id").autoincrement().primaryKey(),
  budgetSetupId: int("budgetSetupId"),
  category: varchar("category", { length: 128 }).notNull(),
  period: varchar("period", { length: 32 }).notNull(),
  actualAmount: decimal("actualAmount", { precision: 15, scale: 2 }).notNull(),
  description: text("description"),
  usageDate: date("usageDate").notNull(),
  retailerId: int("retailerId"),
  scheduleId: int("scheduleId"),
  status: varchar("status", { length: 32 }).default("Recorded"),
  remarks: text("remarks"),
  actor: varchar("actor", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type BudgetActual = typeof budgetActuals.$inferSelect;
export type InsertBudgetActual = typeof budgetActuals.$inferInsert;

// ─── Manufacturing Orders ─────────────────────────────────────────────────────
export const manufacturingOrders = mysqlTable("manufacturing_orders", {
  id: int("id").autoincrement().primaryKey(),
  orderCode: varchar("orderCode", { length: 64 }).notNull(),
  contractorName: varchar("contractorName", { length: 128 }).notNull(),
  contactPerson: varchar("contactPerson", { length: 128 }),
  contactNumber: varchar("contactNumber", { length: 64 }),
  orderDate: date("orderDate").notNull(),
  expectedCompletionDate: date("expectedCompletionDate"),
  actualCompletionDate: date("actualCompletionDate"),
  productId: int("productId").notNull(),
  productName: varchar("productName", { length: 256 }).notNull(),
  sku: varchar("sku", { length: 128 }),
  category: varchar("category", { length: 128 }),
  unit: varchar("unit", { length: 32 }),
  qtyOrdered: int("qtyOrdered").notNull().default(0),
  qtyCompleted: int("qtyCompleted").notNull().default(0),
  qtyReceived: int("qtyReceived").notNull().default(0),
  unitCost: decimal("unitCost", { precision: 15, scale: 2 }).notNull().default("0.00"),
  totalCost: decimal("totalCost", { precision: 15, scale: 2 }).notNull().default("0.00"),
  status: varchar("status", { length: 64 }).notNull().default("Draft"),
  priority: varchar("priority", { length: 32 }).notNull().default("Medium"),
  remarks: text("remarks"),
  actor: varchar("actor", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ManufacturingOrder = typeof manufacturingOrders.$inferSelect;
export type InsertManufacturingOrder = typeof manufacturingOrders.$inferInsert;

// ─── Roles ────────────────────────────────────────────────────────────────────
export const roles = mysqlTable("roles", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 64 }).notNull().unique(),
  description: text("description"),
  isActive: tinyint("isActive").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type Role = typeof roles.$inferSelect;
export type InsertRole = typeof roles.$inferInsert;

// ─── Role Permissions ─────────────────────────────────────────────────────────
export const rolePermissions = mysqlTable("role_permissions", {
  id: int("id").autoincrement().primaryKey(),
  roleId: int("roleId").notNull(),
  module: varchar("module", { length: 64 }).notNull(),
  canView: tinyint("canView").default(0).notNull(),
  canCreate: tinyint("canCreate").default(0).notNull(),
  canEdit: tinyint("canEdit").default(0).notNull(),
  canDelete: tinyint("canDelete").default(0).notNull(),
  canExport: tinyint("canExport").default(0).notNull(),
  canApprove: tinyint("canApprove").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type RolePermission = typeof rolePermissions.$inferSelect;
export type InsertRolePermission = typeof rolePermissions.$inferInsert;

// ─── Schedule Requests ────────────────────────────────────────────────────────
export const scheduleRequests = mysqlTable("schedule_requests", {
  id: int("id").autoincrement().primaryKey(),
  requestCode: varchar("requestCode", { length: 64 }),
  retailerName: varchar("retailerName", { length: 255 }),
  rackType: varchar("rackType", { length: 64 }),
  serviceType: varchar("serviceType", { length: 128 }),
  serviceTypeOther: text("serviceTypeOther"),
  preferredDate: date("preferredDate"),
  preferredTime: varchar("preferredTime", { length: 32 }),
  remark: text("remark"),
  remarks: text("remarks"),
  requestedBy: varchar("requestedBy", { length: 128 }),
  requestedByUserId: int("requestedByUserId"),
  status: varchar("status", { length: 32 }).default("Pending").notNull(),
  reviewedBy: varchar("reviewedBy", { length: 128 }),
  reviewNote: text("reviewNote"),
  linkedScheduleId: int("linkedScheduleId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ScheduleRequest = typeof scheduleRequests.$inferSelect;
export type InsertScheduleRequest = typeof scheduleRequests.$inferInsert;

// ─── Product Locations ────────────────────────────────────────────────────────
export const productLocations = mysqlTable("product_locations", {
  id: int("id").autoincrement().primaryKey(),
  productId: int("productId").notNull(),
  locationName: varchar("locationName", { length: 255 }).notNull(),
  quantity: int("quantity").notNull().default(0),
  remarks: text("remarks"),
  locationType: varchar("location_type", { length: 50 }).notNull().default("Warehouse"),
  retailerId: int("retailer_id"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type ProductLocation = typeof productLocations.$inferSelect;
export type InsertProductLocation = typeof productLocations.$inferInsert;
