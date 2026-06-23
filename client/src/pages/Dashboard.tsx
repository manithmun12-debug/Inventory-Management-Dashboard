import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { useAuthContext } from "@/contexts/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from "recharts";
import {
  Package, ArrowDownToLine, ArrowUpFromLine, AlertTriangle,
  DollarSign, TrendingDown, TrendingUp, Search, X, ChevronRight,
  Store, CalendarDays, Factory
} from "lucide-react";

const C = {
  teal:   "#18B7B5",
  blue:   "#3B82F6",
  purple: "#8B5CF6",
  amber:  "#F59E0B",
  green:  "#10B981",
  red:    "#EF4444",
};

function fmt(n: number | null | undefined) { return (n ?? 0).toLocaleString(); }
function fmtMoney(n: number | null | undefined) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n ?? 0);
}
function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" });
}

function KpiSkeleton() {
  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-[#E2E8F0]">
      <Skeleton className="h-4 w-24 mb-3" />
      <Skeleton className="h-8 w-16 mb-2" />
      <Skeleton className="h-3 w-32" />
    </div>
  );
}

function KpiCard({ label, value, sub, icon: Icon, color, bgColor, onClick }: {
  label: string; value: string; sub?: string;
  icon: React.ElementType; color: string; bgColor: string; onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className="bg-white rounded-2xl p-5 shadow-sm border border-[#E2E8F0] group transition-all duration-200 hover:shadow-md hover:-translate-y-0.5"
      style={{ cursor: onClick ? "pointer" : "default" }}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="rounded-xl p-2.5" style={{ background: bgColor }}>
          <Icon className="h-5 w-5" style={{ color }} />
        </div>
        {onClick && <ChevronRight className="h-4 w-4 text-[#94A3B8] opacity-0 group-hover:opacity-100 transition-opacity" />}
      </div>
      <p className="text-2xl font-bold text-[#1E293B] leading-none mb-1">{value}</p>
      <p className="text-sm font-medium text-[#64748B]">{label}</p>
      {sub && <p className="text-xs text-[#94A3B8] mt-0.5">{sub}</p>}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm border border-[#E2E8F0]">
      <p className="text-sm font-semibold text-[#1E293B] mb-4">{title}</p>
      {children}
    </div>
  );
}

function SearchResult({ type, label, sub, onClick }: { type: string; label: string; sub?: string; onClick: () => void }) {
  const colors: Record<string, string> = { product: C.teal, transaction: C.blue, budget: C.purple };
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 px-3 py-2 hover:bg-[#F8FAFC] rounded-lg text-left transition-colors">
      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full uppercase shrink-0"
        style={{ background: `${colors[type] ?? "#64748B"}20`, color: colors[type] ?? "#64748B" }}>
        {type}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#1E293B] truncate">{label}</p>
        {sub && <p className="text-xs text-[#64748B] truncate">{sub}</p>}
      </div>
    </button>
  );
}

function MfgSummaryCards({ setLocation }: { setLocation: (p: string) => void }) {
  const { data: mfgSummary } = trpc.manufacturingOrders.summary.useQuery();
  const s = mfgSummary as any;
  return (
    <>
      <KpiCard label="Open Orders" value={fmt(s?.openOrders)} sub="Draft + Ordered" icon={Factory} color={C.blue} bgColor="#DBEAFE" onClick={() => setLocation("/manufacturing-orders")} />
      <KpiCard label="In Production" value={fmt(s?.inProduction)} sub="Being manufactured" icon={Factory} color={C.amber} bgColor="#FEF3C7" onClick={() => setLocation("/manufacturing-orders")} />
      <KpiCard label="Completed (Pending Receive)" value={fmt(s?.completedPendingReceive)} sub="Ready to receive" icon={Factory} color={C.green} bgColor="#D1FAE5" onClick={() => setLocation("/manufacturing-orders")} />
      <KpiCard label="Manufacturing Cost" value={new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(s?.totalCost ?? 0)} sub="Total USD" icon={DollarSign} color={C.purple} bgColor="#EDE9FE" onClick={() => setLocation("/manufacturing-orders")} />
    </>
  );
}

export default function Dashboard() {
  const { isAdmin } = useAuthContext();
  const [, setLocation] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearch = (v: string) => {
    setSearchQuery(v);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => setDebouncedQuery(v), 350);
  };

  // Ctrl+K / Cmd+K keyboard shortcut to focus search
  const searchInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const { data: kpis, isLoading: kpisLoading } = trpc.dashboard.kpis.useQuery();
  const [chartDateFrom, setChartDateFrom] = useState("");
  const [chartDateTo, setChartDateTo] = useState("");
  const chartInput = { dateFrom: chartDateFrom || undefined, dateTo: chartDateTo || undefined };
  const { data: charts, isLoading: chartsLoading } = trpc.dashboard.charts.useQuery(chartInput, { enabled: isAdmin });
  const { data: searchResults } = trpc.dashboard.search.useQuery(
    { query: debouncedQuery },
    { enabled: debouncedQuery.length >= 2 }
  );

  const showSearch = debouncedQuery.length >= 2 && !!searchResults;
  const hasResults = showSearch && (
    (searchResults!.products?.length ?? 0) +
    (searchResults!.inTransactions?.length ?? 0) +
    (searchResults!.outTransactions?.length ?? 0) +
    (searchResults!.budgets?.length ?? 0)
  ) > 0;

  const budgetPct = kpis
    ? Math.min(100, Math.round(((kpis.budgetUsed ?? 0) / Math.max(kpis.totalBudget ?? 1, 1)) * 100))
    : 0;

  const clearSearch = () => { setSearchQuery(""); setDebouncedQuery(""); };

  return (
    <div className="space-y-6 page-enter">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center gap-4">
        <div className="flex-1">
          <h1 className="text-xl font-bold text-[#1E293B]">Dashboard</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            {new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          </p>
        </div>
        {/* Global Search */}
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search products, SKU, location… (⌘K)"
            value={searchQuery}
            onChange={e => handleSearch(e.target.value)}
            className="w-full h-10 pl-9 pr-9 rounded-xl border border-[#E2E8F0] bg-white text-sm text-[#1E293B] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#18B7B5] focus:ring-1 focus:ring-[#18B7B5] transition-colors"
          />
          {searchQuery && (
            <button onClick={clearSearch} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#64748B]">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          {showSearch && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-xl shadow-lg border border-[#E2E8F0] z-50 max-h-80 overflow-y-auto p-2">
              {!hasResults ? (
                <p className="text-sm text-[#94A3B8] text-center py-4">No results found</p>
              ) : (
                <>
                  {(searchResults!.products?.length ?? 0) > 0 && (
                    <div className="mb-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] px-3 mb-1">Products</p>
                      {searchResults!.products!.map(p => (
                        <SearchResult key={p.id} type="product" label={p.name} sub={`SKU: ${p.sku} · Stock: ${p.currentStock}`} onClick={() => { setLocation("/products"); clearSearch(); }} />
                      ))}
                    </div>
                  )}
                  {(searchResults!.inTransactions?.length ?? 0) > 0 && (
                    <div className="mb-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] px-3 mb-1">IN Transactions</p>
                      {searchResults!.inTransactions!.map(t => (
                        <SearchResult key={t.id} type="transaction" label={`IN · Qty ${t.quantity}`} sub={String(t.location ?? t.remarks ?? "")} onClick={() => { setLocation("/in-transactions"); clearSearch(); }} />
                      ))}
                    </div>
                  )}
                  {(searchResults!.outTransactions?.length ?? 0) > 0 && (
                    <div className="mb-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] px-3 mb-1">OUT Transactions</p>
                      {searchResults!.outTransactions!.map(t => (
                        <SearchResult key={t.id} type="transaction" label={`OUT · Qty ${t.quantity}`} sub={String(t.location ?? t.remarks ?? "")} onClick={() => { setLocation("/out-transactions"); clearSearch(); }} />
                      ))}
                    </div>
                  )}
                  {(searchResults!.budgets?.length ?? 0) > 0 && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] px-3 mb-1">Budget</p>
                      {searchResults!.budgets!.map(b => (
                        <SearchResult key={b.id} type="budget" label={b.category} sub={`${b.period} · ${fmtMoney(Number(b.allocatedAmount))}`} onClick={() => { setLocation("/budget-planning"); clearSearch(); }} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      {kpisLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: isAdmin ? 10 : 4 }).map((_, i) => <KpiSkeleton key={i} />)}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard label="Total Products" value={fmt(kpis?.totalProducts)} sub="In catalog" icon={Package} color={C.teal} bgColor="#DFF6F5" onClick={() => setLocation("/products")} />
          <KpiCard label="Low Stock" value={fmt(kpis?.lowStockCount)} sub="Below threshold" icon={AlertTriangle} color={C.amber} bgColor="#FEF3C7" onClick={() => setLocation("/products")} />
          <KpiCard label="Total IN" value={fmt(kpis?.totalIn)} sub="Units received" icon={ArrowDownToLine} color={C.teal} bgColor="#DFF6F5" onClick={() => setLocation("/in-transactions")} />
          <KpiCard label="Total OUT" value={fmt(kpis?.totalOut)} sub="Units dispatched" icon={ArrowUpFromLine} color={C.blue} bgColor="#DBEAFE" onClick={() => setLocation("/out-transactions")} />
          {isAdmin && (
            <>
              <KpiCard label="Total Budget" value={fmtMoney(kpis?.totalBudget)} sub="Allocated" icon={DollarSign} color={C.purple} bgColor="#EDE9FE" onClick={() => setLocation("/budget-planning")} />
              <KpiCard label="Budget Used" value={fmtMoney(kpis?.budgetUsed)} sub={`${budgetPct}% of total`} icon={TrendingDown} color={C.amber} bgColor="#FEF3C7" onClick={() => setLocation("/budget-planning")} />
              <KpiCard label="Remaining" value={fmtMoney(kpis?.budgetRemaining)} sub="Available" icon={TrendingUp} color={C.green} bgColor="#D1FAE5" onClick={() => setLocation("/budget-planning")} />
              <KpiCard label="Total Retailers" value={fmt((kpis as any)?.totalRetailers)} sub="Active accounts" icon={Store} color={C.blue} bgColor="#DBEAFE" onClick={() => setLocation("/retailers")} />
              <KpiCard label="Total Schedules" value={fmt((kpis as any)?.totalSchedules)} sub="All time" icon={CalendarDays} color={C.teal} bgColor="#DFF6F5" onClick={() => setLocation("/retailer-scheduling")} />
              <KpiCard label="This Week" value={fmt((kpis as any)?.scheduledThisWeek)} sub="Scheduled visits" icon={CalendarDays} color={C.purple} bgColor="#EDE9FE" onClick={() => setLocation("/retailer-scheduling")} />
              {((kpis as any)?.overdueOrders ?? 0) > 0 && (
                <KpiCard label="Overdue Orders" value={fmt((kpis as any)?.overdueOrders)} sub="Past due date" icon={AlertTriangle} color="#EF4444" bgColor="#FEE2E2" onClick={() => setLocation("/manufacturing-orders")} />
              )}
              <MfgSummaryCards setLocation={setLocation} />
            </>
          )}
        </div>
      )}

      {/* Charts — admin only */}
      {isAdmin && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-1">
            <div className="flex-1">
              <h2 className="text-base font-semibold text-[#1E293B]">Analytics</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Transaction trend overview</p>
            </div>
            <div className="flex items-center gap-2">
              <input type="date" value={chartDateFrom} onChange={e => setChartDateFrom(e.target.value)}
                className="h-8 px-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#1E293B] focus:outline-none focus:border-[#18B7B5]" />
              <span className="text-xs text-[#94A3B8]">to</span>
              <input type="date" value={chartDateTo} onChange={e => setChartDateTo(e.target.value)}
                className="h-8 px-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#1E293B] focus:outline-none focus:border-[#18B7B5]" />
              {(chartDateFrom || chartDateTo) && (
                <button onClick={() => { setChartDateFrom(""); setChartDateTo(""); }}
                  className="h-8 px-2 text-xs rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] hover:bg-[#F8FAFC]">
                  Clear
                </button>
              )}
            </div>
          </div>
          {chartsLoading ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {[1,2,3,4].map(i => (
                <div key={i} className="bg-white rounded-2xl p-5 border border-[#E2E8F0]">
                  <Skeleton className="h-4 w-40 mb-4" />
                  <Skeleton className="h-48 w-full" />
                </div>
              ))}
            </div>
          ) : charts ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Monthly IN vs OUT */}
              <ChartCard title="Monthly IN vs OUT Transactions">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={charts.monthly} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="in" name="IN" fill={C.teal} radius={[4,4,0,0]} />
                    <Bar dataKey="out" name="OUT" fill={C.blue} radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* Budget Planned vs Actual */}
              <ChartCard title="Budget Planned vs Actual Used">
                {(charts.budgetCat?.length ?? 0) === 0 ? (
                  <div className="h-48 flex items-center justify-center text-sm text-[#94A3B8]">No budget data yet</div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={charts.budgetCat} barGap={4}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                      <XAxis dataKey="category" tick={{ fontSize: 10, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="budget" name="Budget" fill={C.purple} radius={[4,4,0,0]} />
                      <Bar dataKey="actual" name="Actual" fill={C.amber} radius={[4,4,0,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

              {/* Remaining Budget by Category */}
              <ChartCard title="Remaining Budget by Category">
                {(charts.budgetCat?.length ?? 0) === 0 ? (
                  <div className="h-48 flex items-center justify-center text-sm text-[#94A3B8]">No budget data yet</div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie data={charts.budgetCat} dataKey="remaining" nameKey="category" cx="50%" cy="50%" outerRadius={75}
                        label={({ name, percent }: any) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false} style={{ fontSize: 10 }}>
                        {charts.budgetCat.map((_: any, i: number) => (
                          <Cell key={i} fill={[C.teal, C.blue, C.purple, C.green, C.amber][i % 5]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 }} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

              {/* Low Stock by Category */}
              <ChartCard title="Low Stock by Category">
                {(charts.lowStockCat?.length ?? 0) === 0 ? (
                  <div className="h-48 flex items-center justify-center text-sm text-[#94A3B8]">No low-stock items</div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={charts.lowStockCat} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                      <YAxis dataKey="category" type="category" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} width={90} />
                      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 }} />
                      <Bar dataKey="count" name="Items" fill={C.amber} radius={[0,4,4,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

              {/* Top 5 OUT Products */}
              <ChartCard title="Top 5 Most Dispatched Products">
                {(charts.topOut?.length ?? 0) === 0 ? (
                  <div className="h-48 flex items-center justify-center text-sm text-[#94A3B8]">No OUT transactions yet</div>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={charts.topOut} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                      <YAxis dataKey="name" type="category" tick={{ fontSize: 10, fill: "#94A3B8" }} axisLine={false} tickLine={false} width={100} />
                      <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 }} />
                      <Bar dataKey="total" name="Qty OUT" fill={C.blue} radius={[0,4,4,0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

              {/* Top 5 Low Stock */}
              <ChartCard title="Top 5 Lowest Stock Products">
                {(charts.topLowStock?.length ?? 0) === 0 ? (
                  <div className="h-48 flex items-center justify-center text-sm text-[#94A3B8]">No low-stock items</div>
                ) : (
                  <div className="space-y-3">
                    {charts.topLowStock.map((p: any, i: number) => {
                      const pct = p.lowStockThreshold > 0 ? Math.min(100, Math.round((p.currentStock / p.lowStockThreshold) * 100)) : 0;
                      return (
                        <div key={p.id} className="flex items-center gap-3">
                          <span className="text-xs font-bold text-[#94A3B8] w-4">{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-center mb-1">
                              <span className="text-xs font-medium text-[#1E293B] truncate">{p.name}</span>
                              <span className="text-xs font-semibold ml-2" style={{ color: C.red }}>{p.currentStock} left</span>
                            </div>
                            <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: pct < 30 ? C.red : C.amber }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </ChartCard>
            </div>
          ) : null}

          {/* Recent Activity Tables */}
          {charts && (
            <>
              <div className="mb-1">
                <h2 className="text-base font-semibold text-[#1E293B]">Recent Activity</h2>
                <p className="text-xs text-[#64748B] mt-0.5">Latest transactions</p>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Recent IN */}
                <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-4 border-b border-[#F1F5F9]">
                    <div className="flex items-center gap-2">
                      <ArrowDownToLine className="h-4 w-4" style={{ color: C.teal }} />
                      <span className="text-sm font-semibold text-[#1E293B]">Recent IN</span>
                    </div>
                    <button onClick={() => setLocation("/in-transactions")} className="text-xs font-medium hover:underline" style={{ color: C.teal }}>View all</button>
                  </div>
                  <div className="divide-y divide-[#F8FAFC]">
                    {(charts.recent?.in?.length ?? 0) === 0 ? (
                      <p className="text-sm text-[#94A3B8] text-center py-6">No IN transactions yet</p>
                    ) : charts.recent.in.map((t: any) => (
                      <div key={t.id} className="flex items-center justify-between px-5 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#1E293B] truncate">{t.productName}</p>
                          <p className="text-xs text-[#94A3B8]">{t.sku} · {t.location ?? "—"}</p>
                        </div>
                        <div className="text-right shrink-0 ml-3">
                          <p className="text-sm font-semibold" style={{ color: C.teal }}>+{t.quantity}</p>
                          <p className="text-xs text-[#94A3B8]">{fmtDate(t.transactionDate)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent OUT */}
                <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-4 border-b border-[#F1F5F9]">
                    <div className="flex items-center gap-2">
                      <ArrowUpFromLine className="h-4 w-4" style={{ color: C.blue }} />
                      <span className="text-sm font-semibold text-[#1E293B]">Recent OUT</span>
                    </div>
                    <button onClick={() => setLocation("/out-transactions")} className="text-xs font-medium hover:underline" style={{ color: C.blue }}>View all</button>
                  </div>
                  <div className="divide-y divide-[#F8FAFC]">
                    {(charts.recent?.out?.length ?? 0) === 0 ? (
                      <p className="text-sm text-[#94A3B8] text-center py-6">No OUT transactions yet</p>
                    ) : charts.recent.out.map((t: any) => (
                      <div key={t.id} className="flex items-center justify-between px-5 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#1E293B] truncate">{t.productName}</p>
                          <p className="text-xs text-[#94A3B8]">{t.sku} · {t.location ?? "—"}</p>
                        </div>
                        <div className="text-right shrink-0 ml-3">
                          <p className="text-sm font-semibold" style={{ color: C.blue }}>-{t.quantity}</p>
                          <p className="text-xs text-[#94A3B8]">{fmtDate(t.transactionDate)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
