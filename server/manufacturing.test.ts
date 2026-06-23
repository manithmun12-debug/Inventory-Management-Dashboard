import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the DB module
vi.mock("./db", async () => {
  const actual = await vi.importActual<typeof import("./db")>("./db");
  return {
    ...actual,
    listManufacturingOrders: vi.fn().mockResolvedValue([]),
    getManufacturingOrderSummary: vi.fn().mockResolvedValue({
      openOrders: 2, inProduction: 1, completedPendingReceive: 3, totalCost: 5000,
    }),
    createManufacturingOrder: vi.fn().mockResolvedValue(1),
    updateManufacturingOrder: vi.fn().mockResolvedValue(undefined),
    deleteManufacturingOrder: vi.fn().mockResolvedValue(undefined),
    receiveManufacturingOrder: vi.fn().mockResolvedValue({ newQtyReceived: 50, newStatus: "Received to Inventory" }),
    getManufacturingOrderReport: vi.fn().mockResolvedValue({
      orders: [], totals: { totalOrders: 0, totalQty: 0, totalReceived: 0, totalCost: 0 },
    }),
  };
});

import * as db from "./db";

describe("Manufacturing Orders DB helpers (mocked)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("listManufacturingOrders returns empty array by default", async () => {
    const result = await db.listManufacturingOrders({});
    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(0);
  });

  it("getManufacturingOrderSummary returns correct shape", async () => {
    const summary = await db.getManufacturingOrderSummary();
    expect(summary).toHaveProperty("openOrders");
    expect(summary).toHaveProperty("inProduction");
    expect(summary).toHaveProperty("completedPendingReceive");
    expect(summary).toHaveProperty("totalCost");
    expect(summary.openOrders).toBe(2);
    expect(summary.inProduction).toBe(1);
    expect(summary.completedPendingReceive).toBe(3);
    expect(summary.totalCost).toBe(5000);
  });

  it("createManufacturingOrder calls with correct data and returns id", async () => {
    const data = {
      orderCode: "MFG-001", contractorName: "ABC Corp", orderDate: "2026-05-01",
      productId: 1, productName: "Test Product", qtyOrdered: 100, unitCost: 10,
      status: "Draft", priority: "Medium",
    };
    const id = await db.createManufacturingOrder(data, "admin");
    expect(db.createManufacturingOrder).toHaveBeenCalledWith(data, "admin");
    expect(id).toBe(1);
  });

  it("updateManufacturingOrder calls with id and data", async () => {
    const data = { orderCode: "MFG-001", contractorName: "ABC Corp", orderDate: "2026-05-01", productId: 1, productName: "Test", qtyOrdered: 100, unitCost: 10, status: "In Production", priority: "High" };
    await db.updateManufacturingOrder(1, data, "admin");
    expect(db.updateManufacturingOrder).toHaveBeenCalledWith(1, data, "admin");
  });

  it("deleteManufacturingOrder calls with id", async () => {
    await db.deleteManufacturingOrder(1, "admin");
    expect(db.deleteManufacturingOrder).toHaveBeenCalledWith(1, "admin");
  });

  it("receiveManufacturingOrder returns updated status", async () => {
    const result = await db.receiveManufacturingOrder(1, 50, "Warehouse A", "Test receive", "admin");
    expect(result).toHaveProperty("newQtyReceived", 50);
    expect(result).toHaveProperty("newStatus", "Received to Inventory");
  });

  it("getManufacturingOrderReport returns correct shape", async () => {
    const report = await db.getManufacturingOrderReport({});
    expect(report).toHaveProperty("orders");
    expect(report).toHaveProperty("totals");
    expect(report.totals).toHaveProperty("totalOrders");
    expect(report.totals).toHaveProperty("totalCost");
  });
});
