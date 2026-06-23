import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { sdk } from "./_core/sdk";
import * as db from "./db";

// ─── Admin guard middleware ───────────────────────────────────────────────────
const adminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  if (ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin access required" });
  }
  return next({ ctx });
});

// ─── App Router ───────────────────────────────────────────────────────────────
export const appRouter = router({
  system: systemRouter,

  // ─── Auth ─────────────────────────────────────────────────────────────────
  auth: router({
    me: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.user) return null;
      return {
        id: ctx.user.id,
        username: (ctx.user as any).username,
        name: ctx.user.name,
        role: ctx.user.role,
      };
    }),

    login: publicProcedure
      .input(z.object({ username: z.string().min(1), password: z.string().min(1) }))
      .mutation(async ({ ctx, input }) => {
        const user = await db.loginUser(input.username, input.password);
        if (!user) {
          throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid username or password" });
        }
        // Create JWT session using the SDK
        const token = await sdk.createSessionToken(user.username!, {
          name: user.name ?? user.username!,
        });
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, token, cookieOptions);
        return {
          id: user.id,
          username: user.username,
          name: user.name,
          role: user.role,
        };
      }),

    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  // ─── Users (admin only) ───────────────────────────────────────────────────
   users: router({
    list: adminProcedure.query(() => db.listUsers()),
    create: adminProcedure
      .input(z.object({
        username: z.string().min(2),
        password: z.string().min(6),
        name: z.string().optional(),
        role: z.enum(["admin", "viewer"]).default("viewer"),
        customRoleId: z.number().optional(),
        customRoleName: z.string().optional(),
      }))
      .mutation(({ input }) => db.createUser(input)),
    updateRole: adminProcedure
      .input(z.object({ id: z.number(), role: z.enum(["admin", "viewer"]), customRoleId: z.number().optional(), customRoleName: z.string().optional() }))
      .mutation(({ input }) => db.updateUserRole(input.id, input.role, input.customRoleId, input.customRoleName)),

    updateStatus: adminProcedure
      .input(z.object({ id: z.number(), status: z.enum(["active", "inactive"]) }))
      .mutation(({ input }) => db.updateUserStatus(input.id, input.status)),

    changePassword: adminProcedure
      .input(z.object({ id: z.number(), newPassword: z.string().min(6) }))
      .mutation(({ input }) => db.changePassword(input.id, input.newPassword)),
  }),

  // ─── Dashboard ────────────────────────────────────────────────────────────
  dashboard: router({
    kpis: protectedProcedure.query(() => db.getDashboardKPIs()),
    charts: adminProcedure
      .input(z.object({ dateFrom: z.string().optional(), dateTo: z.string().optional() }).optional())
      .query(({ input }) => Promise.all([
        db.getMonthlyTransactionTrend(input?.dateFrom, input?.dateTo),
        db.getBudgetByCategory(),
        db.getLowStockByCategory(),
        db.getTopOutProducts(5),
        db.getTopLowStockProducts(5),
        db.getRecentTransactions(6),
      ]).then(([monthly, budgetCat, lowStockCat, topOut, topLowStock, recent]) => ({
        monthly: monthly ?? [],
        budgetCat: budgetCat ?? [],
        lowStockCat: lowStockCat ?? [],
        topOut: topOut ?? [],
        topLowStock: topLowStock ?? [],
        recent: recent ?? { in: [], out: [] },
      }))),
    search: protectedProcedure
      .input(z.object({ query: z.string() }))
      .query(({ input }) => db.globalSearch(input.query)),
  }),

  // ─── Products ─────────────────────────────────────────────────────────────
  products: router({
    list: protectedProcedure.query(() => db.listProducts()),

    create: adminProcedure
      .input(z.object({
        sku: z.string().min(1),
        name: z.string().min(1),
        description: z.string().optional(),
        category: z.string().optional(),
        unit: z.string().optional(),
        currentStock: z.number().int().default(0),
        lowStockThreshold: z.number().int().default(10),
        imageUrl: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createProduct(input, (ctx.user as any).username ?? "admin")),

    update: adminProcedure
      .input(z.object({
        id: z.number(),
        sku: z.string().min(1).optional(),
        name: z.string().min(1).optional(),
        description: z.string().optional(),
        category: z.string().optional(),
        unit: z.string().optional(),
        currentStock: z.number().int().optional(),
        lowStockThreshold: z.number().int().optional(),
        imageUrl: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => {
        const { id, ...data } = input;
        return db.updateProduct(id, data, (ctx.user as any).username ?? "admin");
      }),

    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteProduct(input.id, (ctx.user as any).username ?? "admin")),
    bulkUpload: adminProcedure
      .input(z.object({
        rows: z.array(z.object({
          sku: z.string().min(1),
          name: z.string().min(1),
          category: z.string().optional(),
          unit: z.string().optional(),
          currentStock: z.number().int().optional(),
          lowStockThreshold: z.number().int().optional(),
        })),
        mode: z.enum(["add_new", "update_existing", "skip_duplicates"]),
      }))
      .mutation(({ ctx, input }) => db.bulkCreateOrUpdateProducts(input.rows, input.mode, (ctx.user as any).username ?? "admin")),
  }),

  // ─── Product Locations ──────────────────────────────────────────────────
  productLocations: router({
    list: protectedProcedure
      .input(z.object({ productId: z.number().optional() }).optional())
      .query(({ input }) => db.listProductLocations(input?.productId)),
    upsert: adminProcedure
      .input(z.object({
        productId: z.number(),
        locationName: z.string().min(1),
        quantity: z.number().int().min(0),
        remarks: z.string().optional(),
        locationType: z.string().optional(),
        retailerId: z.number().optional(),
      }))
      .mutation(({ ctx, input }) => db.upsertProductLocation(input, (ctx.user as any).username ?? "admin")),
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteProductLocation(input.id, (ctx.user as any).username ?? "admin")),
    activitySummary: protectedProcedure
      .input(z.object({ productId: z.number() }))
      .query(({ input }) => db.getProductActivitySummary(input.productId)),
    recentActivity: protectedProcedure
      .input(z.object({ productId: z.number(), limit: z.number().optional() }))
      .query(({ input }) => db.getProductRecentActivity(input.productId, input.limit ?? 5)),
    listByLocation: protectedProcedure
      .input(z.object({ locationType: z.string().optional(), locationName: z.string().optional(), retailerId: z.number().optional() }).optional())
      .query(({ input }) => db.listProductsByLocation(input ?? {})),
  }),
  // ─── IN Transactions ──────────────────────────────────────────────────────
  inTransactions: router({
    list: protectedProcedure
      .input(z.object({ dateFrom: z.string().optional(), dateTo: z.string().optional(), location: z.string().optional() }).optional())
      .query(({ input }) => db.listInTransactions(input)),

    create: adminProcedure
      .input(z.object({
        productId: z.number(),
        quantity: z.number().int().positive(),
        transactionDate: z.string(),
        location: z.string().optional(),
        remarks: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createInTransaction(input as any, (ctx.user as any).username ?? "admin")),

    update: adminProcedure
      .input(z.object({
        id: z.number(),
        productId: z.number().optional(),
        quantity: z.number().int().positive().optional(),
        transactionDate: z.string().optional(),
        location: z.string().optional(),
        remarks: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => {
        const { id, ...data } = input;
        return db.updateInTransaction(id, data as any, (ctx.user as any).username ?? "admin");
      }),

    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteInTransaction(input.id, (ctx.user as any).username ?? "admin")),
  }),

  // ─── OUT Transactions ─────────────────────────────────────────────────────
   outTransactions: router({
    list: protectedProcedure
      .input(z.object({ dateFrom: z.string().optional(), dateTo: z.string().optional() }).optional())
      .query(({ input }) => db.listOutTransactions(input)),
    create: adminProcedure
      .input(z.object({
        productId: z.number(),
        quantity: z.number().int().positive(),
        transactionDate: z.string(),
        location: z.string().optional(),
        remarks: z.string().optional(),
        retailerName: z.string().optional(),
        retailerLocation: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createOutTransaction(input as any, (ctx.user as any).username ?? "admin")),
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        productId: z.number().optional(),
        quantity: z.number().int().positive().optional(),
        transactionDate: z.string().optional(),
        location: z.string().optional(),
        remarks: z.string().optional(),
         retailerName: z.string().optional(),
        retailerLocation: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => {
        const { id, ...data } = input;
        return db.updateOutTransaction(id, data as any, (ctx.user as any).username ?? "admin");
      }),
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteOutTransaction(input.id, (ctx.user as any).username ?? "admin")),
  }),

  // ─── Stock Adjustments ────────────────────────────────────────────────────
  stockAdjustments: router({
    list: protectedProcedure.query(() => db.listStockAdjustments()),

    create: adminProcedure
      .input(z.object({
        productId: z.number(),
        productName: z.string().optional(),
        sku: z.string().optional(),
        adjustmentType: z.enum(["Add Stock", "Reduce Stock", "Damage", "Lost", "Spoiled", "Correction", "Other"]).default("Add Stock"),
        quantity: z.number().int().positive(),
        reason: z.string().optional(),
        remarks: z.string().optional(),
        date: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createStockAdjustment(input as any, (ctx.user as any).username ?? "admin")),

    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteStockAdjustment(input.id, (ctx.user as any).username ?? "admin")),
  }),

  // ─── Audit Logs ───────────────────────────────────────────────────────────
  auditLogs: router({
    list: adminProcedure
      .input(z.object({ limit: z.number().optional() }).optional())
      .query(({ input }) => db.listAuditLogs(input?.limit)),
  }),

  // ─── Budget ───────────────────────────────────────────────────────────────
  budget: router({
    listSetups: adminProcedure.query(() => db.listBudgetSetups()),

    createSetup: adminProcedure
      .input(z.object({
        category: z.string().min(1),
        period: z.string().min(1),
        allocatedAmount: z.string(),
        notes: z.string().optional(),
        retailerId: z.number().optional(),
        retailerCode: z.string().optional(),
        scheduleId: z.number().optional(),
        status: z.string().optional(),
        remarks: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createBudgetSetup(input as any, (ctx.user as any).username ?? "admin")),

    updateSetup: adminProcedure
      .input(z.object({
        id: z.number(),
        category: z.string().optional(),
        period: z.string().optional(),
        allocatedAmount: z.string().optional(),
        notes: z.string().optional(),
        retailerId: z.number().optional(),
        retailerCode: z.string().optional(),
        scheduleId: z.number().optional(),
        status: z.string().optional(),
        remarks: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => {
        const { id, ...data } = input;
        return db.updateBudgetSetup(id, data as any, (ctx.user as any).username ?? "admin");
      }),

    deleteSetup: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteBudgetSetup(input.id, (ctx.user as any).username ?? "admin")),

    listActuals: adminProcedure
      .input(z.object({ period: z.string().optional() }).optional())
      .query(({ input }) => db.listBudgetActuals(input)),

    createActual: adminProcedure
      .input(z.object({
        budgetSetupId: z.number().optional(),
        category: z.string().min(1),
        period: z.string().min(1),
        actualAmount: z.string(),
        description: z.string().optional(),
        usageDate: z.string(),
        retailerId: z.number().optional(),
        retailerCode: z.string().optional(),
        scheduleId: z.number().optional(),
        status: z.string().optional(),
        remarks: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createBudgetActual(input as any, (ctx.user as any).username ?? "admin")),

    updateActual: adminProcedure
      .input(z.object({
        id: z.number(),
        category: z.string().optional(),
        period: z.string().optional(),
        actualAmount: z.string().optional(),
        description: z.string().optional(),
        usageDate: z.string().optional(),
        retailerId: z.number().optional(),
        retailerCode: z.string().optional(),
        scheduleId: z.number().optional(),
        status: z.string().optional(),
        remarks: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => {
        const { id, ...data } = input;
        return db.updateBudgetActual(id, data as any, (ctx.user as any).username ?? "admin");
      }),

       deleteActual: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteBudgetActual(input.id, (ctx.user as any).username ?? "admin")),
    logExport: adminProcedure
      .input(z.object({ period: z.string(), format: z.string(), category: z.string(), remarks: z.string().optional() }))
      .mutation(({ ctx, input }) => db.logBudgetExport((ctx.user as any).username ?? "admin", (ctx.user as any).role ?? "admin", input.period, input.format, input.category, input.remarks)),
  }),

  // ─── Budget Categories ───────────────────────────────────────────────────────
  budgetCategories: router({
    list: protectedProcedure
      .input(z.object({ activeOnly: z.boolean().optional() }).optional())
      .query(({ input }) => db.listBudgetCategories(input?.activeOnly ?? false)),
    create: adminProcedure
      .input(z.object({ name: z.string().min(1) }))
      .mutation(({ ctx, input }) => db.createBudgetCategory(input.name, (ctx.user as any).username ?? "admin")),
    update: adminProcedure
      .input(z.object({ id: z.number(), name: z.string().min(1) }))
      .mutation(({ ctx, input }) => db.updateBudgetCategory(input.id, input.name, (ctx.user as any).username ?? "admin")),
    toggle: adminProcedure
      .input(z.object({ id: z.number(), isActive: z.boolean() }))
      .mutation(({ ctx, input }) => db.toggleBudgetCategory(input.id, input.isActive, (ctx.user as any).username ?? "admin")),
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteBudgetCategory(input.id, (ctx.user as any).username ?? "admin")),
  }),

  // ─── Retailers ───────────────────────────────────────────────────────────────
  retailers: router({
    list: protectedProcedure
      .input(z.object({ search: z.string().optional(), status: z.string().optional() }).optional())
      .query(({ input }) => db.listRetailers(input?.search, input?.status)),
    create: adminProcedure
      .input(z.object({
        name: z.string().min(1), code: z.string().optional(),
        contactPerson: z.string().optional(), phone: z.string().optional(),
        email: z.string().optional(), location: z.string().optional(), category: z.string().optional(),
        status: z.string().optional(), shelfInstallDate: z.string().optional(),
        rackFrom: z.string().optional(),
        rack60: z.number().optional(), rack120: z.number().optional(), rack180: z.number().optional(),
        rackWidth: z.string().optional(), rackHeight: z.string().optional(),
        lightBoxStatus: z.string().optional(), lightBoxRemark: z.string().optional(),
        lightBox60: z.number().optional(), lightBox120: z.number().optional(),
        canopy60: z.number().optional(), canopy120: z.number().optional(), canopy180: z.number().optional(),
        canopyWidth: z.string().optional(), canopyHeight: z.string().optional(),
        canopyStatus: z.string().optional(), notes: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createRetailer(input, (ctx.user as any).username ?? "admin")),
    update: adminProcedure
      .input(z.object({
        id: z.number(), name: z.string().min(1), code: z.string().optional(),
        contactPerson: z.string().optional(), phone: z.string().optional(),
        email: z.string().optional(), location: z.string().optional(), category: z.string().optional(),
        status: z.string().optional(), shelfInstallDate: z.string().optional(),
        rackFrom: z.string().optional(),
        rack60: z.number().optional(), rack120: z.number().optional(), rack180: z.number().optional(),
        rackWidth: z.string().optional(), rackHeight: z.string().optional(),
        lightBoxStatus: z.string().optional(), lightBoxRemark: z.string().optional(),
        lightBox60: z.number().optional(), lightBox120: z.number().optional(),
        canopy60: z.number().optional(), canopy120: z.number().optional(), canopy180: z.number().optional(),
        canopyWidth: z.string().optional(), canopyHeight: z.string().optional(),
        canopyStatus: z.string().optional(), notes: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => { const { id, ...data } = input; return db.updateRetailer(id, data, (ctx.user as any).username ?? "admin"); }),
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteRetailer(input.id, (ctx.user as any).username ?? "admin")),
  }),

  // ─── Schedules ───────────────────────────────────────────────────────────────
  schedules: router({
    list: protectedProcedure
      .input(z.object({
        search: z.string().optional(), status: z.string().optional(), priority: z.string().optional(),
        taskType: z.string().optional(), dateFrom: z.string().optional(), dateTo: z.string().optional(),
      }).optional())
      .query(({ input }) => db.listSchedules(input ?? {})),
    summary: protectedProcedure.query(() => db.getScheduleSummary()),
    create: adminProcedure
      .input(z.object({
        retailerId: z.number().optional(), retailerName: z.string().optional(), retailerCode: z.string().optional(),
        contactPerson: z.string().optional(), contactNumber: z.string().optional(),
        location: z.string().optional(), mapLink: z.string().optional(),
        taskType: z.string().optional(), scheduleDate: z.string().optional(),
        startTime: z.string().optional(), endTime: z.string().optional(),
        assignedStaff: z.string().optional(), priority: z.string().optional(), status: z.string().optional(),
        rackType: z.string().optional(), rackSize: z.string().optional(), quantity: z.number().optional(),
        lightBoxRequired: z.boolean().optional(), canopyRequired: z.boolean().optional(),
        remarks: z.string().optional(), beforePhoto: z.string().optional(), afterPhoto: z.string().optional(),
        completionRemarks: z.string().optional(), reminderAt: z.string().optional(), reminderNote: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createSchedule(input, (ctx.user as any).username ?? "admin")),
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        retailerId: z.number().optional(), retailerName: z.string().optional(), retailerCode: z.string().optional(),
        contactPerson: z.string().optional(), contactNumber: z.string().optional(),
        location: z.string().optional(), mapLink: z.string().optional(),
        taskType: z.string().optional(), scheduleDate: z.string().optional(),
        startTime: z.string().optional(), endTime: z.string().optional(),
        assignedStaff: z.string().optional(), priority: z.string().optional(), status: z.string().optional(),
        rackType: z.string().optional(), rackSize: z.string().optional(), quantity: z.number().optional(),
        lightBoxRequired: z.boolean().optional(), canopyRequired: z.boolean().optional(),
        remarks: z.string().optional(), beforePhoto: z.string().optional(), afterPhoto: z.string().optional(),
        completionRemarks: z.string().optional(), reminderAt: z.string().optional(), reminderNote: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => { const { id, ...data } = input; return db.updateSchedule(id, data, (ctx.user as any).username ?? "admin"); }),
     delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteSchedule(input.id, (ctx.user as any).username ?? "admin")),
  }),
  // ─── Manufacturing Orders ───────────────────────────────────────────────────
  manufacturingOrders: router({
    list: protectedProcedure
      .input(z.object({
        search: z.string().optional(), status: z.string().optional(), priority: z.string().optional(),
        contractor: z.string().optional(), dateFrom: z.string().optional(), dateTo: z.string().optional(),
      }).optional())
      .query(({ input }) => db.listManufacturingOrders(input ?? {})),
    summary: protectedProcedure.query(() => db.getManufacturingOrderSummary()),
    create: adminProcedure
      .input(z.object({
        orderCode: z.string(), contractorName: z.string(),
        contactPerson: z.string().optional(), contactNumber: z.string().optional(),
        orderDate: z.string(), expectedCompletionDate: z.string().optional(), actualCompletionDate: z.string().optional(),
        productId: z.number(), productName: z.string(), sku: z.string().optional(),
        category: z.string().optional(), unit: z.string().optional(),
        qtyOrdered: z.number(), qtyCompleted: z.number().optional(), qtyReceived: z.number().optional(),
        unitCost: z.number(), status: z.string().optional(), priority: z.string().optional(), remarks: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createManufacturingOrder(input, (ctx.user as any).username ?? "admin")),
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        orderCode: z.string(), contractorName: z.string(),
        contactPerson: z.string().optional(), contactNumber: z.string().optional(),
        orderDate: z.string(), expectedCompletionDate: z.string().optional(), actualCompletionDate: z.string().optional(),
        productId: z.number(), productName: z.string(), sku: z.string().optional(),
        category: z.string().optional(), unit: z.string().optional(),
        qtyOrdered: z.number(), qtyCompleted: z.number().optional(),
        unitCost: z.number(), status: z.string().optional(), priority: z.string().optional(), remarks: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => { const { id, ...data } = input; return db.updateManufacturingOrder(id, data, (ctx.user as any).username ?? "admin"); }),
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteManufacturingOrder(input.id, (ctx.user as any).username ?? "admin")),
    receive: adminProcedure
      .input(z.object({ id: z.number(), qty: z.number(), location: z.string().optional(), remark: z.string().optional() }))
      .mutation(({ ctx, input }) => db.receiveManufacturingOrder(input.id, input.qty, input.location ?? "", input.remark ?? "", (ctx.user as any).username ?? "admin")),
    report: protectedProcedure
      .input(z.object({ period: z.string().optional(), dateFrom: z.string().optional(), dateTo: z.string().optional() }).optional())
      .query(({ input }) => db.getManufacturingOrderReport(input ?? {})),
  }),

  // ─── Roles & Permissions ─────────────────────────────────────────────────────
  roles: router({
    list: adminProcedure.query(() => db.listRoles()),
    create: adminProcedure
      .input(z.object({ name: z.string().min(1), description: z.string().optional() }))
      .mutation(({ ctx, input }) => db.createRole(input, (ctx.user as any).username ?? "admin")),
    update: adminProcedure
      .input(z.object({ id: z.number(), name: z.string().min(1), description: z.string().optional(), isActive: z.number().optional() }))
      .mutation(({ ctx, input }) => { const { id, ...data } = input; return db.updateRole(id, data, (ctx.user as any).username ?? "admin"); }),
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteRole(input.id, (ctx.user as any).username ?? "admin")),
    getPermissions: adminProcedure
      .input(z.object({ roleId: z.number() }))
      .query(({ input }) => db.getRolePermissions(input.roleId)),
    upsertPermission: adminProcedure
      .input(z.object({
        roleId: z.number(), module: z.string(),
        canView: z.number(), canCreate: z.number(), canEdit: z.number(),
        canDelete: z.number(), canExport: z.number(), canApprove: z.number(),
      }))
      .mutation(({ input }) => db.upsertRolePermission(input)),
  }),
  // ─── User Management ─────────────────────────────────────────────────────────
  userManagement: router({
    list: adminProcedure.query(() => db.listUsersExtended()),
    updateRole: adminProcedure
      .input(z.object({ id: z.number(), role: z.string() }))
      .mutation(({ ctx, input }) => db.updateUserRoleWithAudit(input.id, input.role, (ctx.user as any).username ?? "admin")),
    updateStatus: adminProcedure
      .input(z.object({ id: z.number(), status: z.string() }))
      .mutation(({ ctx, input }) => db.updateUserStatusWithAudit(input.id, input.status, (ctx.user as any).username ?? "admin")),
  }),
  // ─── Schedule Requests ────────────────────────────────────────────────────────
  scheduleRequests: router({
    list: protectedProcedure
      .input(z.object({ status: z.string().optional(), search: z.string().optional() }).optional())
      .query(({ input }) => db.listScheduleRequests(input ?? {})),
    create: protectedProcedure
      .input(z.object({
        retailerName: z.string().optional(), rackType: z.string().optional(),
        serviceType: z.string().optional(), serviceTypeOther: z.string().optional(),
        preferredDate: z.string().optional(), preferredTime: z.string().optional(),
        remark: z.string().optional(),
      }))
      .mutation(({ ctx, input }) => db.createScheduleRequest(input, (ctx.user as any).id, (ctx.user as any).username ?? (ctx.user as any).name ?? "user")),
    updateStatus: adminProcedure
      .input(z.object({ id: z.number(), status: z.string(), reviewNote: z.string().optional() }))
      .mutation(({ ctx, input }) => db.updateScheduleRequestStatus(input.id, input.status, input.reviewNote ?? null, (ctx.user as any).username ?? "admin")),
    delete: adminProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ ctx, input }) => db.deleteScheduleRequest(input.id, (ctx.user as any).username ?? "admin")),
  }),
});
export type AppRouter = typeof appRouter;
