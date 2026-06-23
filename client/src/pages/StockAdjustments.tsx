import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { Plus, Trash2, SlidersHorizontal, Loader2, TrendingUp, TrendingDown, AlertTriangle, Download } from "lucide-react";
import * as XLSX from "xlsx";

const ADJUSTMENT_TYPES = ["Add Stock", "Reduce Stock", "Damage", "Lost", "Spoiled", "Correction", "Other"] as const;
const DECREASE_TYPES = ["Reduce Stock", "Damage", "Lost", "Spoiled"];

const emptyForm = {
  productId: "",
  productName: "",
  sku: "",
  currentStock: 0,
  adjustmentType: "Add Stock" as string,
  quantity: "",
  reason: "",
  remarks: "",
  date: new Date().toISOString().split("T")[0],
};

function AdjTypeBadge({ type }: { type: string }) {
  const isDecrease = DECREASE_TYPES.includes(type);
  return (
    <Badge className={`text-xs font-medium border ${isDecrease ? "bg-red-50 text-red-700 border-red-200" : "bg-green-50 text-green-700 border-green-200"}`}>
      {isDecrease ? <TrendingDown className="h-3 w-3 mr-1 inline" /> : <TrendingUp className="h-3 w-3 mr-1 inline" />}
      {type}
    </Badge>
  );
}

export default function StockAdjustments() {
  const { isAdmin } = useAuthContext();
  const utils = trpc.useUtils();
  const { data: adjustments = [], isLoading } = trpc.stockAdjustments.list.useQuery();
  const { data: productList = [] } = trpc.products.list.useQuery();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  const selectedProduct = useMemo(
    () => (productList as any[]).find((p) => p.id === Number(form.productId)),
    [productList, form.productId]
  );

  const wouldGoNegative = useMemo(() => {
    if (!form.quantity || !form.productId) return false;
    const qty = Number(form.quantity);
    const isDecrease = DECREASE_TYPES.includes(form.adjustmentType);
    if (!isDecrease) return false;
    return (selectedProduct?.currentStock ?? 0) - qty < 0;
  }, [form.quantity, form.productId, form.adjustmentType, selectedProduct]);

  const createMutation = trpc.stockAdjustments.create.useMutation({
    onSuccess: () => {
      utils.stockAdjustments.list.invalidate();
      utils.products.list.invalidate();
      utils.dashboard.kpis.invalidate();
      toast.success("Stock adjustment recorded successfully");
      setOpen(false);
      setForm({ ...emptyForm });
    },
    onError: (e) => toast.error(`Failed: ${e.message}`),
  });

  const deleteMutation = trpc.stockAdjustments.delete.useMutation({
    onSuccess: () => {
      utils.stockAdjustments.list.invalidate();
      utils.products.list.invalidate();
      toast.success("Adjustment reversed and deleted");
      setDeleteId(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const handleProductChange = (productId: string) => {
    const p = (productList as any[]).find((x) => x.id === Number(productId));
    setForm(f => ({
      ...f,
      productId,
      productName: p?.name ?? "",
      sku: p?.sku ?? "",
      currentStock: p?.currentStock ?? 0,
    }));
  };

  const handleSave = () => {
    if (!form.productId) { toast.error("Please select a product."); return; }
    if (!form.quantity || Number(form.quantity) <= 0) { toast.error("Quantity must be a positive number."); return; }
    if (wouldGoNegative && !window.confirm(`Warning: This will make the stock negative (${(selectedProduct?.currentStock ?? 0) - Number(form.quantity)} units). Continue?`)) return;
    createMutation.mutate({
      productId: Number(form.productId),
      productName: form.productName || undefined,
      sku: form.sku || undefined,
      adjustmentType: form.adjustmentType as any,
      quantity: Number(form.quantity),
      reason: form.reason || undefined,
      remarks: form.remarks || undefined,
      date: form.date || undefined,
    });
  };

  function exportExcel() {
    const rows = (adjustments as any[]).map((a: any, i: number) => ({
      No: i + 1,
      Date: a.date ? new Date(a.date).toLocaleDateString() : new Date(a.createdAt).toLocaleDateString(),
      SKU: a.sku ?? "",
      Product: a.productName ?? "",
      "Adjustment Type": a.adjustmentType ?? "",
      Quantity: a.quantity ?? a.adjustmentQty ?? 0,
      Location: a.location ?? "",
      Reason: a.reason ?? "",
      Remarks: a.remarks ?? "",
      "Adjusted By": a.actor ?? "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Stock Adjustments");
    XLSX.writeFile(wb, `stock_adjustments_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("Exported to Excel");
  }

  const filtered = (adjustments as any[]).filter((a) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (a.productName ?? "").toLowerCase().includes(q) ||
      (a.sku ?? "").toLowerCase().includes(q) ||
      (a.adjustmentType ?? "").toLowerCase().includes(q) ||
      (a.reason ?? "").toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#1E293B]">Stock Adjustments</h1>
          <p className="text-sm text-[#64748B] mt-0.5">Manage inventory corrections and adjustments</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={exportExcel} className="gap-1.5 h-9">
              <Download className="h-4 w-4" /> Export
            </Button>
          )}
          {isAdmin && (
            <Button onClick={() => { setForm({ ...emptyForm }); setOpen(true); }} className="bg-[#18B7B5] hover:bg-[#14a3a1] text-white gap-2">
              <Plus className="h-4 w-4" /> New Adjustment
            </Button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: "Total Adjustments", value: adjustments.length, color: "#18B7B5", bg: "#DFF6F5" },
          { label: "Add Stock", value: (adjustments as any[]).filter((a: any) => a.adjustmentType === "Add Stock").length, color: "#10B981", bg: "#D1FAE5" },
          { label: "Reduce / Damage", value: (adjustments as any[]).filter((a: any) => DECREASE_TYPES.includes(a.adjustmentType)).length, color: "#EF4444", bg: "#FEE2E2" },
          { label: "Corrections", value: (adjustments as any[]).filter((a: any) => a.adjustmentType === "Correction").length, color: "#8B5CF6", bg: "#EDE9FE" },
        ].map(c => (
          <Card key={c.label} className="border border-[#E2E8F0] shadow-sm">
            <CardContent className="p-4">
              <div className="rounded-xl p-2 w-fit mb-2" style={{ background: c.bg }}>
                <SlidersHorizontal className="h-4 w-4" style={{ color: c.color }} />
              </div>
              <p className="text-2xl font-bold text-[#1E293B]">{c.value}</p>
              <p className="text-xs text-[#64748B] mt-0.5">{c.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="flex gap-3">
        <Input placeholder="Search by product, SKU, type, reason…" value={search} onChange={e => setSearch(e.target.value)} className="max-w-sm h-9 text-sm" />
      </div>

      <Card className="border border-[#E2E8F0] shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <TableHead className="text-xs font-semibold text-[#64748B]">No</TableHead>
                <TableHead className="text-xs font-semibold text-[#64748B]">Product</TableHead>
                <TableHead className="text-xs font-semibold text-[#64748B]">SKU</TableHead>
                <TableHead className="text-xs font-semibold text-[#64748B]">Type</TableHead>
                <TableHead className="text-xs font-semibold text-[#64748B] text-right">Qty</TableHead>
                <TableHead className="text-xs font-semibold text-[#64748B]">Reason</TableHead>
                <TableHead className="text-xs font-semibold text-[#64748B]">Date</TableHead>
                <TableHead className="text-xs font-semibold text-[#64748B]">By</TableHead>
                {isAdmin && <TableHead className="text-xs font-semibold text-[#64748B] text-right">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: isAdmin ? 9 : 8 }).map((_, j) => (
                      <TableCell key={j}><Skeleton className="h-4 w-full" /></TableCell>
                    ))}
                  </TableRow>
                ))
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 9 : 8} className="text-center py-12">
                    <SlidersHorizontal className="h-10 w-10 mx-auto text-[#CBD5E1] mb-3" />
                    <p className="text-sm font-medium text-[#64748B]">No adjustments found</p>
                    <p className="text-xs text-[#94A3B8] mt-1">Create your first stock adjustment above</p>
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((adj: any, idx: number) => (
                  <TableRow key={adj.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <TableCell className="text-xs text-[#94A3B8]">{idx + 1}</TableCell>
                    <TableCell className="text-sm font-medium text-[#1E293B]">{adj.productName ?? `ID: ${adj.productId}`}</TableCell>
                    <TableCell className="text-xs text-[#64748B]">{adj.sku ?? "—"}</TableCell>
                    <TableCell><AdjTypeBadge type={adj.adjustmentType ?? "Add Stock"} /></TableCell>
                    <TableCell className="text-sm font-semibold text-right">
                      <span className={DECREASE_TYPES.includes(adj.adjustmentType) ? "text-red-600" : "text-green-600"}>
                        {DECREASE_TYPES.includes(adj.adjustmentType) ? "-" : "+"}{adj.quantity}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-[#64748B] max-w-[140px] truncate">{adj.reason ?? "—"}</TableCell>
                    <TableCell className="text-xs text-[#64748B]">
                      {adj.date
                        ? new Date(adj.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })
                        : new Date(adj.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" })}
                    </TableCell>
                    <TableCell className="text-xs text-[#64748B]">{adj.actor ?? "—"}</TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => setDeleteId(adj.id)} className="h-7 w-7 p-0 text-red-400 hover:text-red-600 hover:bg-red-50">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Create Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-[#1E293B]">New Stock Adjustment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#374151]">Product <span className="text-red-500">*</span></Label>
              <Select value={form.productId} onValueChange={handleProductChange}>
                <SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Select product…" /></SelectTrigger>
                <SelectContent>
                  {(productList as any[]).map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>{p.name}{p.sku ? ` (${p.sku})` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {form.productId && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[#374151]">SKU</Label>
                  <Input value={form.sku} readOnly className="h-9 text-sm bg-[#F8FAFC]" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-[#374151]">Current Stock</Label>
                  <Input value={selectedProduct?.currentStock ?? 0} readOnly className="h-9 text-sm bg-[#F8FAFC] font-semibold" />
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#374151]">Adjustment Type <span className="text-red-500">*</span></Label>
              <Select value={form.adjustmentType} onValueChange={v => setForm(f => ({ ...f, adjustmentType: v }))}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ADJUSTMENT_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#374151]">Quantity <span className="text-red-500">*</span></Label>
                <Input type="number" min={1} value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))} className="h-9 text-sm" placeholder="0" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#374151]">Date</Label>
                <Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className="h-9 text-sm" />
              </div>
            </div>
            {wouldGoNegative && (
              <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                <p className="text-xs text-amber-700">This will result in negative stock ({(selectedProduct?.currentStock ?? 0) - Number(form.quantity)} units). Admin confirmation required on save.</p>
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#374151]">Reason</Label>
              <Input value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} className="h-9 text-sm" placeholder="e.g. Physical count correction" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-[#374151]">Remarks</Label>
              <Textarea value={form.remarks} onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))} className="text-sm resize-none" rows={2} placeholder="Additional notes…" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} className="h-9 text-sm">Cancel</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending} className="h-9 text-sm bg-[#18B7B5] hover:bg-[#14a3a1] text-white gap-2">
              {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Save Adjustment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle className="text-base font-semibold text-[#1E293B]">Reverse Adjustment?</DialogTitle></DialogHeader>
          <p className="text-sm text-[#64748B] py-2">This will reverse the stock change and delete the record. This action cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)} className="h-9 text-sm">Cancel</Button>
            <Button variant="destructive" onClick={() => deleteId && deleteMutation.mutate({ id: deleteId })} disabled={deleteMutation.isPending} className="h-9 text-sm gap-2">
              {deleteMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Reverse & Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
