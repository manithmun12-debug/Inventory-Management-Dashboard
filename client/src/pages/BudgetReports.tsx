import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { FileText, Download, Filter, Eye, Loader2, TrendingUp, TrendingDown, Minus } from "lucide-react";
import * as XLSX from "xlsx";
import { toast } from "sonner";

const PERIODS = ["Weekly", "Monthly", "Quarterly", "Yearly"] as const;
const FORMATS = ["Excel (.xlsx)", "PDF (.pdf)"] as const;
const STATUS_OPTIONS = ["All", "Planned", "In Progress", "Completed", "Over Budget", "On Track"] as const;

function getDateRange(period: string): { from: string; to: string } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (period === "Weekly") {
    const day = now.getDay();
    const from = new Date(now); from.setDate(now.getDate() - day);
    const to = new Date(from); to.setDate(from.getDate() + 6);
    return { from: fmt(from), to: fmt(to) };
  }
  if (period === "Monthly") {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { from: fmt(from), to: fmt(to) };
  }
  if (period === "Quarterly") {
    const q = Math.floor(now.getMonth() / 3);
    const from = new Date(now.getFullYear(), q * 3, 1);
    const to = new Date(now.getFullYear(), q * 3 + 3, 0);
    return { from: fmt(from), to: fmt(to) };
  }
  // Yearly
  return { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` };
}

type BudgetSetupRow = {
  id: number;
  category: string;
  period: string;
  allocatedAmount: string | number;
  notes?: string | null;
  remarks?: string | null;
  status?: string | null;
  retailerId?: number | null;
  scheduleId?: number | null;
  actor?: string | null;
  createdAt: Date;
};

type BudgetActualRow = {
  id: number;
  category: string;
  period: string;
  actualAmount: string | number;
  description?: string | null;
  usageDate: string | Date;
  retailerId?: number | null;
  scheduleId?: number | null;
  status?: string | null;
  remarks?: string | null;
  actor?: string | null;
  createdAt: Date;
};

type CategorySummary = {
  category: string;
  planned: number;
  actual: number;
  remaining: number;
  pct: number;
  status: "over" | "on-track" | "unused";
};

function buildSummary(setups: BudgetSetupRow[], actuals: BudgetActualRow[]): CategorySummary[] {
  const map = new Map<string, { planned: number; actual: number }>();
  setups.forEach(s => {
    const v = map.get(s.category) ?? { planned: 0, actual: 0 };
    v.planned += Number(s.allocatedAmount);
    map.set(s.category, v);
  });
  actuals.forEach(a => {
    const v = map.get(a.category) ?? { planned: 0, actual: 0 };
    v.actual += Number(a.actualAmount);
    map.set(a.category, v);
  });
  return Array.from(map.entries()).map(([category, { planned, actual }]) => {
    const remaining = planned - actual;
    const pct = planned > 0 ? Math.min(100, Math.round((actual / planned) * 100)) : 0;
    const status: "over" | "on-track" | "unused" = actual > planned ? "over" : planned === 0 ? "unused" : "on-track";
    return { category, planned, actual, remaining, pct, status };
  });
}

export default function BudgetReports() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [period, setPeriod] = useState<string>("Monthly");
  const [format, setFormat] = useState<string>("Excel (.xlsx)");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [retailerFilter, setRetailerFilter] = useState("All");
  const [dateFrom, setDateFrom] = useState(() => getDateRange("Monthly").from);
  const [dateTo, setDateTo] = useState(() => getDateRange("Monthly").to);
  const [remarks, setRemarks] = useState("");
  const [showPreview, setShowPreview] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const { data: setups = [] } = trpc.budget.listSetups.useQuery();
  const { data: actuals = [] } = trpc.budget.listActuals.useQuery({});
  const { data: categories = [] } = trpc.budgetCategories.list.useQuery();
  const { data: retailersList = [] } = trpc.retailers.list.useQuery({});
  const logExport = trpc.budget.logExport.useMutation();

  // Filter setups and actuals by date range and category/retailer
  const filteredSetups = useMemo(() => {
    return (setups as BudgetSetupRow[]).filter(s => {
      if (categoryFilter !== "All" && s.category !== categoryFilter) return false;
      if (retailerFilter !== "All" && String(s.retailerId) !== retailerFilter) return false;
      if (statusFilter !== "All" && s.status !== statusFilter) return false;
      return true;
    });
  }, [setups, categoryFilter, retailerFilter, statusFilter]);

  const filteredActuals = useMemo(() => {
    return (actuals as BudgetActualRow[]).filter(a => {
      if (categoryFilter !== "All" && a.category !== categoryFilter) return false;
      if (retailerFilter !== "All" && String(a.retailerId) !== retailerFilter) return false;
      const usageDateStr = typeof a.usageDate === 'string' ? a.usageDate : a.usageDate.toISOString().slice(0, 10);
      if (dateFrom && usageDateStr < dateFrom) return false;
      if (dateTo && usageDateStr > dateTo) return false;
      return true;
    });
  }, [actuals, categoryFilter, retailerFilter, dateFrom, dateTo]);

  const summary = useMemo(() => buildSummary(filteredSetups, filteredActuals), [filteredSetups, filteredActuals]);

  const totalPlanned = summary.reduce((s, r) => s + r.planned, 0);
  const totalActual = summary.reduce((s, r) => s + r.actual, 0);
  const totalRemaining = totalPlanned - totalActual;

  const handlePeriodChange = (v: string) => {
    setPeriod(v);
    const range = getDateRange(v);
    setDateFrom(range.from);
    setDateTo(range.to);
  };

  const handleExport = async () => {
    if (!isAdmin) { toast.error("Export is restricted to admin users."); return; }
    setIsExporting(true);
    try {
      const reportTitle = `LOCSTOC Budget Report — ${period}`;
      const generatedDate = new Date().toLocaleString();

      if (format === "Excel (.xlsx)") {
        const wb = XLSX.utils.book_new();

        // Summary sheet
        const summaryData = [
          ["LOCSTOC Budget Report"],
          [`Period: ${period}`, `Date Range: ${dateFrom} to ${dateTo}`],
          [`Generated: ${generatedDate}`],
          [`Category Filter: ${categoryFilter}`, `Retailer Filter: ${retailerFilter === "All" ? "All" : retailersList.find((r: { id: number }) => r.id === Number(retailerFilter))?.name ?? retailerFilter}`],
          [],
          ["Total Planned", totalPlanned.toFixed(2)],
          ["Total Actual Used", totalActual.toFixed(2)],
          ["Total Remaining", totalRemaining.toFixed(2)],
          [],
          ["Category Breakdown"],
          ["Category", "Planned (USD)", "Actual Used (USD)", "Remaining (USD)", "Usage %", "Status"],
          ...summary.map(r => [r.category, r.planned.toFixed(2), r.actual.toFixed(2), r.remaining.toFixed(2), `${r.pct}%`, r.status === "over" ? "Over Budget" : r.status === "unused" ? "Unused" : "On Track"]),
        ];
        if (remarks) { summaryData.push([], ["Remarks", remarks]); }
        const ws1 = XLSX.utils.aoa_to_sheet(summaryData);
        XLSX.utils.book_append_sheet(wb, ws1, "Summary");

        // Budget Setups sheet
        const setupsData = [
          ["Budget Setup Records"],
          ["ID", "Category", "Period", "Allocated Amount", "Status", "Retailer ID", "Schedule ID", "Notes", "Remarks", "Actor", "Created At"],
          ...filteredSetups.map(s => [s.id, s.category, s.period, Number(s.allocatedAmount).toFixed(2), s.status ?? "", s.retailerId ?? "", s.scheduleId ?? "", s.notes ?? "", s.remarks ?? "", s.actor ?? "", new Date(s.createdAt).toLocaleString()]),
        ];
        const ws2 = XLSX.utils.aoa_to_sheet(setupsData);
        XLSX.utils.book_append_sheet(wb, ws2, "Budget Setups");

        // Actual Usage sheet
        const actualsData = [
          ["Actual Usage Records"],
          ["ID", "Category", "Period", "Actual Amount", "Usage Date", "Status", "Retailer ID", "Schedule ID", "Description", "Remarks", "Actor", "Created At"],
          ...filteredActuals.map(a => [a.id, a.category, a.period, Number(a.actualAmount).toFixed(2), a.usageDate, a.status ?? "", a.retailerId ?? "", a.scheduleId ?? "", a.description ?? "", a.remarks ?? "", a.actor ?? "", new Date(a.createdAt).toLocaleString()]),
        ];
        const ws3 = XLSX.utils.aoa_to_sheet(actualsData);
        XLSX.utils.book_append_sheet(wb, ws3, "Actual Usage");

        XLSX.writeFile(wb, `LOCSTOC_Budget_Report_${period}_${dateFrom}_${dateTo}.xlsx`);
        toast.success("Excel report exported successfully.");
      } else {
        // PDF via print
        const printContent = `
          <html><head><title>${reportTitle}</title>
          <style>
            body { font-family: Arial, sans-serif; font-size: 12px; margin: 20px; }
            h1 { color: #18B7B5; font-size: 20px; margin-bottom: 4px; }
            h2 { font-size: 14px; color: #333; margin-top: 16px; margin-bottom: 8px; }
            .meta { color: #666; font-size: 11px; margin-bottom: 16px; }
            .totals { display: flex; gap: 24px; margin: 16px 0; }
            .total-card { background: #f8f9fa; border: 1px solid #e0e0e0; border-radius: 6px; padding: 10px 16px; }
            .total-card .label { font-size: 10px; color: #888; text-transform: uppercase; }
            .total-card .value { font-size: 18px; font-weight: bold; color: #081C43; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; }
            th { background: #081C43; color: white; padding: 6px 8px; text-align: left; font-size: 11px; }
            td { padding: 5px 8px; border-bottom: 1px solid #eee; font-size: 11px; }
            tr:nth-child(even) td { background: #f9f9f9; }
            .over { color: #dc2626; font-weight: bold; }
            .on-track { color: #16a34a; }
            .unused { color: #9ca3af; }
            .remarks { margin-top: 16px; padding: 10px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 4px; }
            @media print { button { display: none; } }
          </style></head><body>
          <h1>LOCSTOC Budget Report</h1>
          <div class="meta">
            Period: <strong>${period}</strong> &nbsp;|&nbsp;
            Date Range: <strong>${dateFrom} to ${dateTo}</strong> &nbsp;|&nbsp;
            Category: <strong>${categoryFilter}</strong> &nbsp;|&nbsp;
            Generated: <strong>${generatedDate}</strong>
          </div>
          <div class="totals">
            <div class="total-card"><div class="label">Total Planned</div><div class="value">$ ${totalPlanned.toFixed(2)}</div></div>
            <div class="total-card"><div class="label">Total Actual Used</div><div class="value">$ ${totalActual.toFixed(2)}</div></div>
            <div class="total-card"><div class="label">Total Remaining</div><div class="value" style="color:${totalRemaining >= 0 ? '#16a34a' : '#dc2626'}">$ ${totalRemaining.toFixed(2)}</div></div>
          </div>
          <h2>Category Breakdown</h2>
          <table>
            <tr><th>Category</th><th>Planned (USD)</th><th>Actual Used (USD)</th><th>Remaining (USD)</th><th>Usage %</th><th>Status</th></tr>
            ${summary.map(r => `<tr>
              <td>${r.category}</td>
              <td>${r.planned.toFixed(2)}</td>
              <td>${r.actual.toFixed(2)}</td>
              <td class="${r.remaining < 0 ? "over" : ""}">${r.remaining.toFixed(2)}</td>
              <td>${r.pct}%</td>
              <td class="${r.status === "over" ? "over" : r.status === "unused" ? "unused" : "on-track"}">${r.status === "over" ? "Over Budget" : r.status === "unused" ? "Unused" : "On Track"}</td>
            </tr>`).join("")}
          </table>
          <h2>Budget Setup Records</h2>
          <table>
            <tr><th>Category</th><th>Period</th><th>Allocated (USD)</th><th>Status</th><th>Notes</th><th>Actor</th></tr>
            ${filteredSetups.map(s => `<tr>
              <td>${s.category}</td><td>${s.period}</td>
              <td>${Number(s.allocatedAmount).toFixed(2)}</td>
              <td>${s.status ?? ""}</td>
              <td>${s.notes ?? ""}</td>
              <td>${s.actor ?? ""}</td>
            </tr>`).join("")}
          </table>
          <h2>Actual Usage Records</h2>
          <table>
            <tr><th>Category</th><th>Period</th><th>Actual (USD)</th><th>Date</th><th>Description</th><th>Actor</th></tr>
            ${filteredActuals.map(a => `<tr>
              <td>${a.category}</td><td>${a.period}</td>
              <td>${Number(a.actualAmount).toFixed(2)}</td>
              <td>${typeof a.usageDate === 'string' ? a.usageDate : a.usageDate.toISOString().slice(0,10)}</td>
              <td>${a.description ?? ""}</td>
              <td>${a.actor ?? ""}</td>
            </tr>`).join("")}
          </table>
          ${remarks ? `<div class="remarks"><strong>Remarks:</strong> ${remarks}</div>` : ""}
          </body></html>`;
        const win = window.open("", "_blank");
        if (win) {
          win.document.write(printContent);
          win.document.close();
          win.focus();
          setTimeout(() => { win.print(); }, 500);
        }
        toast.success("PDF report opened for printing.");
      }

      // Log export to audit trail
      await logExport.mutateAsync({
        period,
        format: format.includes("Excel") ? "Excel" : "PDF",
        category: categoryFilter,
        remarks: remarks || undefined,
      });
    } catch (e) {
      toast.error("Export failed. Please try again.");
    } finally {
      setIsExporting(false);
      setShowPreview(false);
    }
  };

  const statusBadge = (s: "over" | "on-track" | "unused") => {
    if (s === "over") return <Badge className="bg-red-100 text-red-700 border-red-200">Over Budget</Badge>;
    if (s === "unused") return <Badge className="bg-gray-100 text-gray-500 border-gray-200">Unused</Badge>;
    return <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">On Track</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <FileText className="h-6 w-6" /> Budget Reports
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Generate and export budget reports by period, category, and retailer</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setShowPreview(true)} className="bg-[#18B7B5] hover:bg-[#14a3a1] text-white gap-2">
            <Eye className="h-4 w-4" /> Preview & Export
          </Button>
        )}
      </div>

      {/* Filters */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-muted-foreground">
            <Filter className="h-4 w-4" /> Report Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Period</Label>
              <Select value={period} onValueChange={handlePeriodChange}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PERIODS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Category</Label>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Categories</SelectItem>
                  {(categories as { id: number; name: string; isActive: number }[]).map(c => (
                    <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Retailer</Label>
              <Select value={retailerFilter} onValueChange={setRetailerFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Retailers</SelectItem>
                  {(retailersList as { id: number; name: string }[]).map(r => (
                    <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Date From</Label>
              <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Date To</Label>
              <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Remarks (optional)</Label>
              <Input placeholder="Add remarks for this report..." value={remarks} onChange={e => setRemarks(e.target.value)} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Planned", value: totalPlanned, color: "text-[#081C43]", icon: <TrendingUp className="h-5 w-5 text-[#18B7B5]" /> },
          { label: "Total Actual Used", value: totalActual, color: totalActual > totalPlanned ? "text-red-600" : "text-emerald-600", icon: <TrendingDown className="h-5 w-5 text-amber-500" /> },
          { label: "Total Remaining", value: totalRemaining, color: totalRemaining < 0 ? "text-red-600" : "text-emerald-600", icon: <Minus className="h-5 w-5 text-slate-400" /> },
        ].map(card => (
          <Card key={card.label} className="border-0 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-muted-foreground uppercase tracking-wide">{card.label}</span>
                {card.icon}
              </div>
              <div className={`text-2xl font-bold ${card.color}`}>$ {card.value.toFixed(2)}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Category Breakdown Table */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Category Breakdown</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {summary.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-muted-foreground">
              <FileText className="h-8 w-8 mb-2 opacity-30" />
              <p className="text-sm">No budget data for the selected filters</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Planned (USD)</TableHead>
                  <TableHead className="text-right">Actual Used (USD)</TableHead>
                  <TableHead className="text-right">Remaining (USD)</TableHead>
                  <TableHead className="w-32">Usage</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.map(row => (
                  <TableRow key={row.category}>
                    <TableCell className="font-medium">{row.category}</TableCell>
                    <TableCell className="text-right text-sm">{row.planned.toFixed(2)}</TableCell>
                    <TableCell className="text-right text-sm">{row.actual.toFixed(2)}</TableCell>
                    <TableCell className={`text-right text-sm font-medium ${row.remaining < 0 ? "text-red-600" : "text-emerald-600"}`}>
                      {row.remaining.toFixed(2)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress value={row.pct} className="h-1.5 flex-1" />
                        <span className="text-xs text-muted-foreground w-8">{row.pct}%</span>
                      </div>
                    </TableCell>
                    <TableCell>{statusBadge(row.status)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Preview & Export Modal */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#18B7B5]" /> Export Report Preview
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Export format selector */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Export Format</Label>
                <Select value={format} onValueChange={setFormat}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FORMATS.map(f => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Period</Label>
                <Select value={period} onValueChange={handlePeriodChange}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PERIODS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Separator />

            {/* Summary preview */}
            <div>
              <h3 className="font-semibold text-sm mb-3">Report Summary</h3>
              <div className="bg-muted/40 rounded-lg p-4 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Report Title</span><span className="font-medium">LOCSTOC Budget Report — {period}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Date Range</span><span>{dateFrom} to {dateTo}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Category Filter</span><span>{categoryFilter}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Retailer Filter</span><span>{retailerFilter === "All" ? "All" : (retailersList as { id: number; name: string }[]).find(r => r.id === Number(retailerFilter))?.name ?? retailerFilter}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Generated Date</span><span>{new Date().toLocaleString()}</span></div>
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-sm mb-3">Budget Totals</h3>
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Total Planned", value: totalPlanned, cls: "text-[#081C43]" },
                  { label: "Total Actual", value: totalActual, cls: totalActual > totalPlanned ? "text-red-600" : "text-emerald-600" },
                  { label: "Total Remaining", value: totalRemaining, cls: totalRemaining < 0 ? "text-red-600" : "text-emerald-600" },
                ].map(c => (
                  <div key={c.label} className="bg-muted/40 rounded p-3 text-center">
                    <div className="text-xs text-muted-foreground mb-1">{c.label}</div>
                    <div className={`font-bold ${c.cls}`}>$ {c.value.toFixed(2)}</div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-sm mb-3">Category Breakdown ({summary.length} categories)</h3>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {summary.map(row => (
                  <div key={row.category} className="flex items-center gap-3 text-sm">
                    <span className="w-36 truncate font-medium">{row.category}</span>
                    <div className="flex-1">
                      <Progress value={row.pct} className="h-1.5" />
                    </div>
                    <span className="w-10 text-right text-xs text-muted-foreground">{row.pct}%</span>
                    {statusBadge(row.status)}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-semibold text-sm mb-2">Records to Export</h3>
              <div className="flex gap-4 text-sm text-muted-foreground">
                <span>{filteredSetups.length} budget setup records</span>
                <span>{filteredActuals.length} actual usage records</span>
              </div>
            </div>

            {remarks && (
              <div className="bg-amber-50 border border-amber-200 rounded p-3 text-sm">
                <span className="font-medium">Remarks: </span>{remarks}
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowPreview(false)}>Cancel</Button>
            <Button
              onClick={handleExport}
              disabled={isExporting}
              className="bg-[#18B7B5] hover:bg-[#14a3a1] text-white gap-2"
            >
              {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Export {format.includes("Excel") ? "Excel" : "PDF"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
