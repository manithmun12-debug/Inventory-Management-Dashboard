import { describe, expect, it, vi, beforeEach } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// ─── Mock db module ───────────────────────────────────────────────────────────
vi.mock("./db", () => ({
  loginUser: vi.fn(),
  listUsers: vi.fn().mockResolvedValue([]),
  createUser: vi.fn().mockResolvedValue({ id: 1, username: "newuser", role: "viewer" }),
  updateUserRole: vi.fn().mockResolvedValue(undefined),
  updateUserStatus: vi.fn().mockResolvedValue(undefined),
  changePassword: vi.fn().mockResolvedValue(undefined),
  getDashboardKPIs: vi.fn().mockResolvedValue({
    totalProducts: 5, lowStockCount: 1, totalInQty: 100, totalOutQty: 50,
    totalBudget: 10000, totalActual: 4000, budgetRemaining: 6000,
  }),
  listProducts: vi.fn().mockResolvedValue([]),
  createProduct: vi.fn().mockResolvedValue({ id: 1, sku: "SKU-001", name: "Test Product" }),
  updateProduct: vi.fn().mockResolvedValue(undefined),
  deleteProduct: vi.fn().mockResolvedValue(undefined),
  listInTransactions: vi.fn().mockResolvedValue([]),
  createInTransaction: vi.fn().mockResolvedValue({ id: 1, productId: 1, quantity: 10 }),
  updateInTransaction: vi.fn().mockResolvedValue(undefined),
  deleteInTransaction: vi.fn().mockResolvedValue(undefined),
  listOutTransactions: vi.fn().mockResolvedValue([]),
  createOutTransaction: vi.fn().mockResolvedValue({ id: 1, productId: 1, quantity: 5 }),
  updateOutTransaction: vi.fn().mockResolvedValue(undefined),
  deleteOutTransaction: vi.fn().mockResolvedValue(undefined),
  listStockAdjustments: vi.fn().mockResolvedValue([]),
  createStockAdjustment: vi.fn().mockResolvedValue({ id: 1, productId: 1, quantity: 5 }),
  deleteStockAdjustment: vi.fn().mockResolvedValue(undefined),
  listAuditLogs: vi.fn().mockResolvedValue([]),
  listBudgetSetups: vi.fn().mockResolvedValue([]),
  createBudgetSetup: vi.fn().mockResolvedValue({ id: 1, category: "Ops", period: "2024-Q1", allocatedAmount: "5000" }),
  updateBudgetSetup: vi.fn().mockResolvedValue(undefined),
  deleteBudgetSetup: vi.fn().mockResolvedValue(undefined),
  listBudgetActuals: vi.fn().mockResolvedValue([]),
  createBudgetActual: vi.fn().mockResolvedValue({ id: 1, category: "Ops", period: "2024-Q1", actualAmount: "1000" }),
  updateBudgetActual: vi.fn().mockResolvedValue(undefined),
  deleteBudgetActual: vi.fn().mockResolvedValue(undefined),
  upsertUser: vi.fn().mockResolvedValue(undefined),
  getUserByOpenId: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./_core/sdk", () => ({
  sdk: {
    createSessionToken: vi.fn().mockResolvedValue("mock-token"),
    verifySessionToken: vi.fn().mockResolvedValue(null),
  },
}));

// ─── Context helpers ──────────────────────────────────────────────────────────
function makeCtx(role: "admin" | "viewer" | null = null): TrpcContext {
  const clearedCookies: string[] = [];
  const setCookies: Array<{ name: string; value: string }> = [];

  const user = role
    ? {
        id: 1,
        openId: "test-open-id",
        username: role === "admin" ? "admin" : "viewer",
        name: role === "admin" ? "Admin User" : "Viewer User",
        email: null,
        loginMethod: "local",
        role,
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      }
    : null;

  return {
    user: user as any,
    req: { protocol: "https", headers: {} } as any,
    res: {
      cookie: (name: string, value: string) => setCookies.push({ name, value }),
      clearCookie: (name: string) => clearedCookies.push(name),
    } as any,
  };
}

// ─── Auth tests ───────────────────────────────────────────────────────────────
describe("auth.me", () => {
  it("returns null when unauthenticated", async () => {
    const caller = appRouter.createCaller(makeCtx(null));
    const result = await caller.auth.me();
    expect(result).toBeNull();
  });

  it("returns user info when authenticated", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const result = await caller.auth.me();
    expect(result).toMatchObject({ role: "admin", username: "admin" });
  });
});

describe("auth.logout", () => {
  it("clears session cookie and returns success", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const result = await caller.auth.logout();
    expect(result).toEqual({ success: true });
  });
});

// ─── Role guard tests ─────────────────────────────────────────────────────────
describe("adminProcedure guard", () => {
  it("allows admin to list users", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const result = await caller.users.list();
    expect(Array.isArray(result)).toBe(true);
  });

  it("blocks viewer from listing users", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    await expect(caller.users.list()).rejects.toThrow("Admin access required");
  });

  it("blocks unauthenticated from listing users", async () => {
    const caller = appRouter.createCaller(makeCtx(null));
    await expect(caller.users.list()).rejects.toThrow();
  });

  it("blocks viewer from creating products", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    await expect(caller.products.create({
      sku: "SKU-001", name: "Test", currentStock: 0, lowStockThreshold: 5,
    })).rejects.toThrow("Admin access required");
  });

  it("blocks viewer from accessing audit logs", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    await expect(caller.auditLogs.list()).rejects.toThrow("Admin access required");
  });

  it("blocks viewer from accessing budget setups", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    await expect(caller.budget.listSetups()).rejects.toThrow("Admin access required");
  });
});

// ─── Dashboard tests ──────────────────────────────────────────────────────────
describe("dashboard.kpis", () => {
  it("returns KPI data for admin", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const kpis = await caller.dashboard.kpis();
    expect(kpis).toMatchObject({
      totalProducts: 5,
      lowStockCount: 1,
      totalBudget: 10000,
    });
  });

  it("returns KPI data for viewer", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    const kpis = await caller.dashboard.kpis();
    expect(kpis).toBeDefined();
  });
});

// ─── Products tests ───────────────────────────────────────────────────────────
describe("products", () => {
  it("allows viewer to list products", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    const result = await caller.products.list();
    expect(Array.isArray(result)).toBe(true);
  });

  it("allows admin to create product", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const result = await caller.products.create({
      sku: "SKU-001", name: "Test Product", currentStock: 10, lowStockThreshold: 5,
    });
    expect(result).toMatchObject({ sku: "SKU-001" });
  });

  it("allows admin to delete product", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    await expect(caller.products.delete({ id: 1 })).resolves.not.toThrow();
  });
});

// ─── Transactions tests ───────────────────────────────────────────────────────
describe("inTransactions", () => {
  it("allows viewer to list IN transactions", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    const result = await caller.inTransactions.list();
    expect(Array.isArray(result)).toBe(true);
  });

  it("allows admin to create IN transaction", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const result = await caller.inTransactions.create({
      productId: 1, quantity: 10, transactionDate: "2024-01-15",
    });
    expect(result).toMatchObject({ quantity: 10 });
  });

  it("blocks viewer from creating IN transaction", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    await expect(caller.inTransactions.create({
      productId: 1, quantity: 10, transactionDate: "2024-01-15",
    })).rejects.toThrow("Admin access required");
  });
});

describe("outTransactions", () => {
  it("allows admin to create OUT transaction", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const result = await caller.outTransactions.create({
      productId: 1, quantity: 5, transactionDate: "2024-01-15",
    });
    expect(result).toMatchObject({ quantity: 5 });
  });

  it("blocks viewer from creating OUT transaction", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    await expect(caller.outTransactions.create({
      productId: 1, quantity: 5, transactionDate: "2024-01-15",
    })).rejects.toThrow("Admin access required");
  });
});

// ─── Budget tests ─────────────────────────────────────────────────────────────
describe("budget", () => {
  it("allows admin to create budget setup", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const result = await caller.budget.createSetup({
      category: "Operations", period: "2024-Q1", allocatedAmount: "5000",
    });
    expect(result).toMatchObject({ category: "Ops" });
  });

  it("allows admin to create actual usage", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const result = await caller.budget.createActual({
      category: "Operations", period: "2024-Q1", actualAmount: "1000", usageDate: "2024-01-15",
    });
    expect(result).toMatchObject({ actualAmount: "1000" });
  });

  it("blocks viewer from creating budget setup", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    await expect(caller.budget.createSetup({
      category: "Operations", period: "2024-Q1", allocatedAmount: "5000",
    })).rejects.toThrow("Admin access required");
  });
});

// ─── Stock Adjustments tests ──────────────────────────────────────────────────
describe("stockAdjustments", () => {
  it("allows viewer to list adjustments", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    const result = await caller.stockAdjustments.list();
    expect(Array.isArray(result)).toBe(true);
  });

  it("allows admin to create adjustment", async () => {
    const caller = appRouter.createCaller(makeCtx("admin"));
    const result = await caller.stockAdjustments.create({ productId: 1, quantity: 5 });
    expect(result).toMatchObject({ quantity: 5 });
  });

  it("blocks viewer from creating adjustment", async () => {
    const caller = appRouter.createCaller(makeCtx("viewer"));
    await expect(caller.stockAdjustments.create({ productId: 1, quantity: 5 })).rejects.toThrow("Admin access required");
  });
});
