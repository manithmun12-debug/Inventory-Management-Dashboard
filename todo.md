# Inventory & Budget Management System — TODO

## Database & Schema
- [x] Define full Drizzle schema: users, products, in_transactions, out_transactions, stock_adjustments, audit_logs, offboarding_products, budget_setups, budget_actuals
- [x] Generate and apply MySQL migration via webdev_execute_sql

## Server Layer
- [x] db.ts: custom auth helpers (login, create user, get by username)
- [x] db.ts: products CRUD helpers
- [x] db.ts: in_transactions CRUD helpers
- [x] db.ts: out_transactions CRUD helpers
- [x] db.ts: stock_adjustments CRUD helpers
- [x] db.ts: audit_log helpers (insert log, list logs)
- [x] db.ts: budget_setups CRUD helpers
- [x] db.ts: budget_actuals CRUD helpers
- [x] db.ts: dashboard KPI aggregation helpers
- [x] routers.ts: auth router (login, logout, me)
- [x] routers.ts: products router (admin-gated writes)
- [x] routers.ts: in_transactions router (admin-gated writes, CSV export)
- [x] routers.ts: out_transactions router (admin-gated writes, CSV export)
- [x] routers.ts: stock_adjustments router (admin-gated)
- [x] routers.ts: audit_logs router (admin-only read)
- [x] routers.ts: budget router (admin-gated writes)
- [x] routers.ts: dashboard router

## Frontend
- [x] Custom login page (username/password, no OAuth)
- [x] AuthContext with role-aware state
- [x] AppLayout with role-based sidebar navigation
- [x] Dashboard page: inventory + budget KPI cards (admin only)
- [x] Products page: full CRUD with image URL and low stock threshold
- [x] IN Transactions page: full CRUD, date filter, CSV export
- [x] OUT Transactions page: full CRUD, date filter, CSV export (blank page bug fixed)
- [x] Stock Adjustments page: CRUD with reason and remarks
- [x] Record Tracker page: audit log table (admin only)
- [x] Budget Planning page: 4 tabs — Budget vs Actual, Budget Setup, Actual Usage, Reports
- [x] Budget Reports tab: Excel + CSV export
- [x] Role-based navigation: hide Record Tracker and Budget Planning from viewers

## Quality
- [x] 26 Vitest tests for auth, role guards, and all key procedures
- [x] TypeScript check passes (0 errors)
- [x] Checkpoint saved and published

## Branding & UI Overhaul (Phase 2)
- [x] Upload LOCSTOC logo to CDN and apply to Login + Sidebar
- [x] Apply full LOCSTOC color system to index.css (primary #18B7B5, accent #081C43, etc.)
- [x] Rebrand Login page: LOCSTOC logo, new title/subtitle, teal button, gradient background
- [x] Rebuild Sidebar: LOCSTOC logo, teal active states, user profile section bottom
- [x] Dashboard global search bar (products, SKU, category, location, transactions, budget)
- [x] Clickable KPI cards navigating to detail pages
- [x] Dashboard charts: Monthly IN vs OUT, Budget Planned vs Actual, Remaining by Category, Low Stock by Category, Top 5 OUT, Top 5 Low Stock
- [x] Dashboard recent tables: recent IN, recent OUT
- [x] Products page: Bulk Upload button (admin only), CSV/Excel upload modal, template download, validation, preview, import options
- [x] Confirm dialogs before all delete actions
- [x] Loading skeletons on data tables
- [x] Empty state illustrations/messages
- [x] Responsive design improvements

## Phase 3: New Modules

### Budget Category Management
- [x] budget_categories table (id, name, isActive, createdAt, updatedAt)
- [x] Seed 8 default categories
- [x] DB helpers: list, create, update, delete, deactivate categories
- [x] Router: categories CRUD with admin guard + usage check before delete
- [x] Budget Planning: replace manual category text input with dropdown from active categories
- [x] Budget Planning: add 5th tab "Budget Categories" with CRUD table
- [x] Category table: search, status badge (Active/Inactive), activate/deactivate toggle, edit, delete
- [x] Prevent duplicate category names (server-side)
- [x] Prevent delete if category used in budget records (show deactivate option)
- [x] "Manage Categories" quick link beside category dropdown (admin only)
- [x] Record Tracker: log add/edit/delete/deactivate category actions

### Budget Report Export
- [x] Report Export modal under Budget Planning Reports tab
- [x] Period selector: Weekly / Monthly / Quarterly / Yearly
- [x] Format selector: Excel (.xlsx) / PDF (.pdf)
- [x] Filters: date range, category, status
- [x] Preview summary before export (totals, breakdown)
- [x] Excel export with full report structure
- [x] PDF export with title, period, date, totals, category breakdown, table, remarks
- [x] Record Tracker: log export activity (user, role, period, format, category, module)

### Retailer Management
- [x] retailers table (id, name, code, contactPerson, phone, email, location, category, status, shelfInstallDate, rackFrom, rack60, rack120, rack180, lightBoxStatus, lightBoxRemark, canopy60, canopy120, canopy180, canopyStatus, notes, actor, createdAt, updatedAt)
- [x] DB helpers: list, create, update, delete retailers
- [x] Router: retailers CRUD with admin guard
- [x] Retailer Management page with grouped column headers (Rack Type, Light Box, Canopy)
- [x] Sticky No + Retailer Name columns, horizontal scroll
- [x] Status badges: active (green), inactive (red)
- [x] Light Box badges: Yes (green), No (red)
- [x] CRUD modal with sections: Basic, Contact, Rack, Light Box, Canopy, Notes
- [x] Search by name/code/contact/location, filter by status
- [x] Export Excel/CSV
- [x] Record Tracker: log add/edit/delete retailer actions
- [x] Viewer: view only, no edit/delete

### Retailer Scheduling
- [x] schedules table (id, retailerId, retailerName, retailerCode, contactPerson, contactNumber, location, mapLink, taskType, scheduleDate, startTime, endTime, assignedStaff, priority, status, rackType, rackSize, quantity, lightBoxRequired, canopyRequired, remarks, beforePhoto, afterPhoto, completionRemarks, reminderAt, reminderNote, createdAt, updatedAt)
- [x] DB helpers: list, create, update, delete, get by date range
- [x] Router: schedules CRUD with admin guard
- [x] Retailer Scheduling page: Calendar view + Table view tabs
- [x] Summary cards: Today, Upcoming, Completed this week, Overdue, Cancelled
- [x] Calendar: monthly/weekly/daily, color by status, click to view/edit
- [x] Table: search, filter by date/status/priority/taskType/staff, sort, pagination
- [x] Schedule form modal: 4 sections (Retailer Info, Schedule Details, Work Scope, Completion Proof)
- [x] Auto-fill retailer code from dropdown
- [x] Export Excel/PDF schedule report
- [x] Record Tracker: log add/edit/delete/status-update/export actions
- [x] Viewer: view only

## Phase 4: Full SaaS Upgrade

### DB Migrations
- [x] Add retailerId, scheduleId, status, remarks to budget_setups
- [x] Add retailerId, scheduleId, status, remarks to budget_actuals
- [x] Add EXPORT to audit_logs action enum
- [x] Verify retailers and schedules tables have all required columns

### Sidebar Rebuild
- [x] Collapsible sidebar with LOCSTOC logo
- [x] Grouped sections: Dashboard, Inventory, Retailer Operations, Budget, Reports, Admin, Settings
- [x] Submenu expand/collapse with icons
- [x] Active page highlight
- [x] Role-based visibility (viewer cannot see Admin section)
- [x] User profile + logout at bottom

### Retailer Management Page (/retailers)
- [x] Grouped table headers (Rack Type, Light Box, Canopy Type)
- [x] Sticky No + Retailer Name columns, horizontal scroll
- [x] CRUD: add, edit, delete with confirm dialog
- [x] Search by name, code, status, rackFrom
- [x] Filter by status, rackFrom, installation date
- [x] Status badge: Completed=green, Disassembled=red, Pending=orange
- [x] Export Excel/CSV
- [x] Audit log for add/edit/delete/export

### Retailer Scheduling Page (/retailer-scheduling)
- [x] Calendar view (monthly/weekly/daily, color by status)
- [x] Table view with search/filter/sort/pagination
- [x] CRUD with all schedule fields
- [x] Retailer dropdown auto-fills code and info
- [x] Summary cards: today, upcoming, completed this week, overdue, cancelled
- [x] Export Excel/PDF
- [x] Audit log for add/edit/delete/status update/export

### Budget Planning Upgrade
- [x] Add retailerId + retailer dropdown to budget_setups and budget_actuals
- [x] Add scheduleId + schedule dropdown (optional) to budgets
- [x] Add status field (Planned/Approved/In Progress/Used/Over Budget/Cancelled)
- [x] Add remarks field to budget forms
- [x] Remaining = Planned - Actual, over budget warning
- [x] Progress bar showing % used
- [x] Updated table columns: Date, Retailer, Code, Category, Planned, Actual, Remaining, %Used, Status, Schedule, Remarks
- [x] Search by retailer name, code, category, status, remarks
- [x] Filter by retailer, category, status, date range

### Budget Reports Page (/budget-reports)
- [x] Standalone page under Budget section in sidebar
- [x] Period: Weekly/Monthly/Quarterly/Yearly/Annual/Custom
- [x] Format: Excel/PDF
- [x] Filters: retailer, retailer code, category, status, date range, related schedule
- [x] Report includes: title, period, generated date, generated by, totals, breakdown by category/retailer/status, table, remarks
- [x] Preview summary modal before export
- [x] Audit log for every export

### Dashboard Upgrade
- [x] 10 KPI cards: Products, Low Stock, Total IN, Total OUT, Total Retailers, Pending Schedules, Total Budget, Budget Used, Remaining Budget, Over Budget Items
- [x] 7 charts: IN vs OUT, Budget planned vs actual, Budget by retailer, Budget by category, Schedule status, Retailer status, Low stock by category
- [x] 6 recent tables: Recent IN, Recent OUT, Recent retailers, Upcoming schedules, Recent budget usage, Over budget items
- [x] All cards clickable linking to filtered detail pages

### App Routes
- [x] /retailers route added
- [x] /retailer-scheduling route added
- [x] /budget-reports route added

## Phase 5: Manufacturing Orders Module

### Database
- [x] manufacturing_orders table: id, orderCode, contractorName, contactPerson, contactNumber, orderDate, expectedCompletionDate, actualCompletionDate, productId, productName, sku, category, unit, qtyOrdered, qtyCompleted, qtyReceived, unitCost, totalCost, status, priority, remarks, actor, createdAt, updatedAt
- [x] Apply migration via webdev_execute_sql

### Server
- [x] db.ts: listManufacturingOrders, createManufacturingOrder, updateManufacturingOrder, deleteManufacturingOrder, receiveToInventory helpers
- [x] routers.ts: manufacturingOrders router (list, create, update, delete, receive, report)
- [x] receiveToInventory: increase product stock + create IN transaction + update qtyReceived + audit log

### Frontend
- [x] ManufacturingOrders.tsx page: full CRUD table with search/filter/sort/pagination
- [x] Summary cards: Open Orders, In Production, Completed (Pending Receive), Manufacturing Cost (USD) — all clickable
- [x] Create/Edit modal: Basic info, Product (searchable dropdown auto-fill), Quantities, Cost, Status
- [x] Receive to Inventory modal: qty input, location, remark, confirm
- [x] Status badges: Draft, Ordered, In Production, Partially Completed, Completed, Received to Inventory, Cancelled
- [x] Progress bar: qty completed / qty ordered
- [x] USD cost formatting ($1,000.00)
- [x] Export Excel (weekly/monthly/quarterly/yearly)
- [x] Loading skeleton, empty state, toast notifications, confirm dialogs
- [x] Record Tracker: log add/edit/delete/status update/receive/export actions

### Navigation & Dashboard
- [x] Add /manufacturing-orders route in App.tsx
- [x] Add Manufacturing Orders to sidebar (under Operations/Procurement section)
- [x] Dashboard cards: Open Orders, In Production, Completed (Pending Receive), Manufacturing Cost (USD) — clickable
- [x] Admin: full access; Viewer: view only (no create/edit/delete/receive)

### Access Control
- [x] Admin: View, Create, Edit, Delete, Receive, Export
- [x] Viewer: View only

## Enhancement Pass

### Critical Fixes
- [x] Fix blank InTransactions.tsx and OutTransactions.tsx — wire to TransactionPage with type="in"/"out"
- [x] Products pagination — 25 rows/page, page size selector (10/25/50/100), "Showing X–Y of Z" label
- [x] Products filters — category dropdown + Low Stock Only toggle
- [x] Budget overspend alerts — red progress bar + "Over Budget" badge (≥100%), amber "Near Limit" badge (≥80%)
- [x] Manufacturing overdue alerts — red "Overdue" badge on past-due non-completed orders; "Overdue Orders" KPI card on Dashboard

### Improvements
- [x] Dark mode toggle — moon/sun icon in sidebar footer calling toggleTheme()
- [x] Stock Adjustments export — XLSX export button for filtered rows
- [x] Dashboard date range filter — From/To date picker, pass to dashboard.charts tRPC query, default last 6 months
- [x] Retailers quick-filters — Active/Inactive toggle + category dropdown beside search bar
- [x] Record Tracker action filter — action type dropdown (CREATE/UPDATE/DELETE)
- [x] Notification bell — bell icon in sidebar header, dropdown with low-stock products + overdue mfg orders, unread badge
- [x] Keyboard shortcut — Cmd+K/Ctrl+K focuses global search in Dashboard, show hint in input
- [x] Fix window.__searchTimer — replace with useRef<ReturnType<typeof setTimeout>>
- [x] Consolidate hardcoded colors — replace hex values with CSS custom properties in Dashboard.tsx etc.
- [x] Per-page error boundaries — wrap each route in ErrorBoundary in App.tsx
- [x] Fix Dashboard KPI cards showing 0 despite products having stock > 0 in DB
