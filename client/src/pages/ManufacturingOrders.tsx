import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Search, Download, Edit, Trash2, Package, Factory, CheckCircle2, DollarSign, ArrowDownToLine, Filter, AlertTriangle } from "lucide-react";
import * as XLSX from "xlsx";

type Order = {
  id: number; orderCode?: string; contractorName?: string; contactPerson?: string; contactNumber?: string;
  orderDate?: string; expectedCompletionDate?: string; actualCompletionDate?: string;
  productId?: number; productName?: string; sku?: string; category?: string; unit?: string;
  qtyOrdered?: number; qtyCompleted?: number; qtyReceived?: number;
  unitCost?: number | string; totalCost?: number | string;
  status?: string; priority?: string; remarks?: string; createdAt?: string;
};

const STATUS_COLORS: Record<string, string> = {
  Draft: "bg-gray-100 text-gray-700 border-gray-200",
  Ordered: "bg-blue-100 text-blue-700 border-blue-200",
  "In Production": "bg-amber-100 text-amber-700 border-amber-200",
  "Partially Completed": "bg-orange-100 text-orange-700 border-orange-200",
  Completed: "bg-emerald-100 text-emerald-700 border-emerald-200",
  "Received to Inventory": "bg-teal-100 text-teal-700 border-teal-200",
  Cancelled: "bg-red-100 text-red-700 border-red-200",
};

const PRIORITY_COLORS: Record<string, string> = {
  Urgent: "bg-red-100 text-red-700",
  High: "bg-orange-100 text-orange-700",
  Medium: "bg-amber-100 text-amber-700",
  Low: "bg-green-100 text-green-700",
};

const STATUSES = ["Draft", "Ordered", "In Production", "Partially Completed", "Completed", "Received to Inventory", "Cancelled"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

const fmt = (v: number | string | undefined) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(v ?? 0));

const EMPTY_FORM = {
  orderCode: "", contractorName: "", contactPerson: "", contactNumber: "",
  orderDate: "", expectedCompletionDate: "", actualCompletionDate: "",
  productId: "", productName: "", sku: "", category: "", unit: "",
  qtyOrdered: "", qtyCompleted: "0", unitCost: "",
  status: "Draft", priority: "Medium", remarks: "",
};

export default function ManufacturingOrders() {
  const { user } = useAuthContext();
  const isAdmin = (user as any)?.role === "admin";
  const utils = trpc.useUtils();

  const { data: orders = [], isLoading } = trpc.manufacturingOrders.list.useQuery({});
  const { data: summary } = trpc.manufacturingOrders.summary.useQuery();
  const { data: products = [] } = trpc.products.list.useQuery();

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterPriority, setFilterPriority] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Order | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [receiveOrder, setReceiveOrder] = useState<Order | null>(null);
  const [receiveForm, setReceiveForm] = useState({ qty: "", location: "", remark: "" });
  const [productSearch, setProductSearch] = useState("");
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [reportOpen, setReportOpen] = useState(false);
  const [reportPeriod, setReportPeriod] = useState("monthly");
  const [reportDateFrom, setReportDateFrom] = useState("");
  const [reportDateTo, setReportDateTo] = useState("");
  const [activeCard, setActiveCard] = useState<string | null>(null);

  const createMutation = trpc.manufacturingOrders.create.useMutation({
    onSuccess: () => { utils.manufacturingOrders.list.invalidate(); utils.manufacturingOrders.summary.invalidate(); toast.success("Order created"); setOpen(false); resetForm(); },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.manufacturingOrders.update.useMutation({
    onSuccess: () => { utils.manufacturingOrders.list.invalidate(); utils.manufacturingOrders.summary.invalidate(); toast.success("Order updated"); setOpen(false); resetForm(); },
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.manufacturingOrders.delete.useMutation({
    onSuccess: () => { utils.manufacturingOrders.list.invalidate(); utils.manufacturingOrders.summary.invalidate(); toast.success("Order deleted"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });
  const receiveMutation = trpc.manufacturingOrders.receive.useMutation({
    onSuccess: (data) => {
      utils.manufacturingOrders.list.invalidate(); utils.manufacturingOrders.summary.invalidate();
      utils.products.list.invalidate();
      toast.success(`Received! New status: ${(data as any)?.newStatus ?? "Updated"}`);
      setReceiveOrder(null); setReceiveForm({ qty: "", location: "", remark: "" });
    },
    onError: (e) => toast.error(e.message),
  });

  function resetForm() { setForm({ ...EMPTY_FORM }); setEditing(null); setProductSearch(""); }

  function openAdd() { resetForm(); setOpen(true); }
  function openEdit(o: Order) {
    setEditing(o);
    setForm({
      orderCode: o.orderCode ?? "", contractorName: o.contractorName ?? "",
      contactPerson: o.contactPerson ?? "", contactNumber: o.contactNumber ?? "",
      orderDate: o.orderDate?.split("T")[0] ?? "", expectedCompletionDate: o.expectedCompletionDate?.split("T")[0] ?? "",
      actualCompletionDate: o.actualCompletionDate?.split("T")[0] ?? "",
      productId: String(o.productId ?? ""), productName: o.productName ?? "",
      sku: o.sku ?? "", category: o.category ?? "", unit: o.unit ?? "",
      qtyOrdered: String(o.qtyOrdered ?? ""), qtyCompleted: String(o.qtyCompleted ?? "0"),
      unitCost: String(o.unitCost ?? ""),
      status: o.status ?? "Draft", priority: o.priority ?? "Medium", remarks: o.remarks ?? "",
    });
    setProductSearch(o.sku ? `${o.sku} - ${o.productName}` : (o.productName ?? ""));
    setOpen(true);
  }

  function selectProduct(p: any) {
    setForm(prev => ({ ...prev, productId: String(p.id), productName: p.name, sku: p.sku ?? "", category: p.category ?? "", unit: p.unit ?? "" }));
    setProductSearch(`${p.sku ?? ""} - ${p.name}`);
    setShowProductDropdown(false);
  }

  const filteredProducts = useMemo(() => {
    if (!productSearch || productSearch.includes(" - ")) return (products as any[]).slice(0, 10);
    const q = productSearch.toLowerCase();
    return (products as any[]).filter((p: any) => p.name?.toLowerCase().includes(q) || p.sku?.toLowerCase().includes(q)).slice(0, 10);
  }, [products, productSearch]);

  function handleSave() {
    if (!form.productId) { toast.error("Please select a product"); return; }
    if (!form.contractorName) { toast.error("Contractor name is required"); return; }
    if (!form.orderDate) { toast.error("Order date is required"); return; }
    if (!form.qtyOrdered || Number(form.qtyOrdered) <= 0) { toast.error("Quantity ordered must be > 0"); return; }
    const payload = {
      orderCode: form.orderCode || `MFG-${Date.now()}`,
      contractorName: form.contractorName, contactPerson: form.contactPerson || undefined,
      contactNumber: form.contactNumber || undefined, orderDate: form.orderDate,
      expectedCompletionDate: form.expectedCompletionDate || undefined,
      actualCompletionDate: form.actualCompletionDate || undefined,
      productId: Number(form.productId), productName: form.productName,
      sku: form.sku || undefined, category: form.category || undefined, unit: form.unit || undefined,
      qtyOrdered: Number(form.qtyOrdered), qtyCompleted: Number(form.qtyCompleted ?? 0),
      unitCost: Number(form.unitCost ?? 0),
      status: form.status, priority: form.priority, remarks: form.remarks || undefined,
    };
    if (editing) updateMutation.mutate({ id: editing.id, ...payload });
    else createMutation.mutate(payload);
  }

  function handleReceive() {
    if (!receiveOrder) return;
    const qty = Number(receiveForm.qty);
    if (!qty || qty <= 0) { toast.error("Quantity must be > 0"); return; }
    receiveMutation.mutate({ id: receiveOrder.id, qty, location: receiveForm.location || undefined, remark: receiveForm.remark || undefined });
  }

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const isOverdue = (o: Order) => {
    if (!o.expectedCompletionDate) return false;
    if (["Received to Inventory", "Cancelled"].includes(o.status ?? "")) return false;
    const d = new Date(o.expectedCompletionDate); d.setHours(0, 0, 0, 0);
    return d < today;
  };
  const overdueOrders = useMemo(() => (orders as Order[]).filter(isOverdue), [orders]);

  const filtered = useMemo(() => {
    let list = orders as Order[];
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(o =>
        o.orderCode?.toLowerCase().includes(q) || o.contractorName?.toLowerCase().includes(q) ||
        o.productName?.toLowerCase().includes(q) || o.sku?.toLowerCase().includes(q)
      );
    }
    if (filterStatus !== "all") list = list.filter(o => o.status === filterStatus);
    if (filterPriority !== "all") list = list.filter(o => o.priority === filterPriority);
    if (activeCard === "open") list = list.filter(o => ["Draft", "Ordered"].includes(o.status ?? ""));
    if (activeCard === "inprod") list = list.filter(o => o.status === "In Production");
    if (activeCard === "completed") list = list.filter(o => ["Completed", "Partially Completed"].includes(o.status ?? ""));
    return list;
  }, [orders, search, filterStatus, filterPriority, activeCard]);

  function exportExcel() {
    const rows = filtered.map((o, i) => ({
      No: i + 1, "Order ID": o.orderCode, Contractor: o.contractorName,
      "Product": `${o.sku ?? ""} - ${o.productName}`, "Qty Ordered": o.qtyOrdered,
      "Qty Completed": o.qtyCompleted, "Qty Received": o.qtyReceived,
      "Unit Cost (USD)": Number(o.unitCost ?? 0).toFixed(2),
      "Total Cost (USD)": Number(o.totalCost ?? 0).toFixed(2),
      Status: o.status, Priority: o.priority, "Order Date": o.orderDate,
      "Expected Completion": o.expectedCompletionDate, Remarks: o.remarks,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Manufacturing Orders");
    XLSX.writeFile(wb, `manufacturing_orders_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("Exported to Excel");
  }

  const summaryCards = [
    { key: "open", label: "Open Orders", value: (summary as any)?.openOrders ?? 0, icon: Package, color: "text-blue-600 bg-blue-50", border: "border-blue-200" },
    { key: "inprod", label: "In Production", value: (summary as any)?.inProduction ?? 0, icon: Factory, color: "text-amber-600 bg-amber-50", border: "border-amber-200" },
    { key: "completed", label: "Completed (Pending Receive)", value: (summary as any)?.completedPendingReceive ?? 0, icon: CheckCircle2, color: "text-emerald-600 bg-emerald-50", border: "border-emerald-200" },
    { key: "cost", label: "Manufacturing Cost", value: fmt((summary as any)?.totalCost ?? 0), icon: DollarSign, color: "text-teal-600 bg-teal-50", border: "border-teal-200", isText: true },
  ];

  const canReceive = (o: Order) => ["In Production", "Partially Completed", "Completed"].includes(o.status ?? "");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Factory className="h-6 w-6 text-primary" /> Manufacturing Orders
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Track contractor orders and receive to inventory</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={exportExcel} className="gap-1.5">
              <Download className="h-4 w-4" /> Export
            </Button>
          )}
          {isAdmin && (
            <Button size="sm" onClick={openAdd} className="gap-1.5 bg-primary hover:bg-primary/90">
              <Plus className="h-4 w-4" /> New Order
            </Button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {summaryCards.map(card => (
          <button
            key={card.key}
            onClick={() => setActiveCard(activeCard === card.key ? null : card.key)}
            className={`bg-card border rounded-xl p-4 shadow-sm text-left transition-all hover:shadow-md ${activeCard === card.key ? `ring-2 ring-primary ${card.border}` : ""}`}
          >
            <div className={`inline-flex p-2 rounded-lg mb-2 ${card.color}`}>
              <card.icon className="h-4 w-4" />
            </div>
            <p className="text-2xl font-bold">{card.isText ? card.value : card.value}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{card.label}</p>
          </button>
        ))}
      </div>

      {/* Overdue Alert Banner */}
      {overdueOrders.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-red-700">
            <strong>{overdueOrders.length} order{overdueOrders.length > 1 ? "s" : ""} overdue:</strong>{" "}
            {overdueOrders.slice(0, 5).map(o => o.orderCode ?? `#${o.id}`).join(", ")}
            {overdueOrders.length > 5 && ` and ${overdueOrders.length - 5} more`}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search order ID, contractor, product, SKU…" value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-44"><Filter className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" /><SelectValue placeholder="All Statuses" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterPriority} onValueChange={setFilterPriority}>
          <SelectTrigger className="w-36"><SelectValue placeholder="All Priorities" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Priorities</SelectItem>
            {PRIORITIES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        {activeCard && (
          <Button variant="ghost" size="sm" onClick={() => setActiveCard(null)} className="text-muted-foreground">
            Clear filter ×
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="bg-card border rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/30">
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Order ID</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Contractor</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Product</th>
                <th className="text-right px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Qty Ordered</th>
                <th className="text-right px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Completed</th>
                <th className="text-right px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Received</th>
                <th className="text-right px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Unit Cost</th>
                <th className="text-right px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Total Cost</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Status</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Order Date</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Expected</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Priority</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Progress</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b">
                    {Array.from({ length: 14 }).map((_, j) => (
                      <td key={j} className="px-4 py-3"><Skeleton className="h-4 w-full" /></td>
                    ))}
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={14} className="text-center py-16 text-muted-foreground">
                    <Factory className="h-10 w-10 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No manufacturing orders found</p>
                    <p className="text-xs mt-1">Create your first order to get started</p>
                  </td>
                </tr>
              ) : (
                filtered.map(o => {
                  const pct = o.qtyOrdered ? Math.round((Number(o.qtyCompleted ?? 0) / Number(o.qtyOrdered)) * 100) : 0;
                  return (
                    <tr key={o.id} className="border-b hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-primary">{o.orderCode}</td>
                      <td className="px-4 py-3 font-medium whitespace-nowrap">{o.contractorName}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{o.productName}</div>
                        {o.sku && <div className="text-xs text-muted-foreground">{o.sku}</div>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">{o.qtyOrdered}</td>
                      <td className="px-4 py-3 text-right font-mono">{o.qtyCompleted ?? 0}</td>
                      <td className="px-4 py-3 text-right font-mono">{o.qtyReceived ?? 0}</td>
                      <td className="px-4 py-3 text-right font-mono text-sm">{fmt(o.unitCost)}</td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-semibold">{fmt(o.totalCost)}</td>
                      <td className="px-4 py-3">
                        <Badge className={`text-xs font-medium border ${STATUS_COLORS[o.status ?? ""] ?? "bg-gray-100 text-gray-600"}`}>{o.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">{o.orderDate?.split("T")[0]}</td>
                      <td className="px-4 py-3 text-sm whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className={isOverdue(o) ? "text-red-600 font-medium" : "text-muted-foreground"}>
                            {o.expectedCompletionDate?.split("T")[0] ?? "—"}
                          </span>
                          {isOverdue(o) && <Badge className="text-[10px] px-1.5 py-0 bg-red-100 text-red-700 border-red-200">Overdue</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${PRIORITY_COLORS[o.priority ?? ""] ?? "bg-gray-100 text-gray-600"}`}>{o.priority}</span>
                      </td>
                      <td className="px-4 py-3 min-w-[100px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-muted rounded-full h-1.5">
                            <div className="bg-primary h-1.5 rounded-full transition-all" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs text-muted-foreground w-8 text-right">{pct}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {isAdmin && canReceive(o) && (
                            <Button size="sm" variant="outline" className="h-7 px-2 text-xs gap-1 text-teal-700 border-teal-200 hover:bg-teal-50"
                              onClick={() => { setReceiveOrder(o); setReceiveForm({ qty: "", location: "", remark: "" }); }}>
                              <ArrowDownToLine className="h-3 w-3" /> Receive
                            </Button>
                          )}
                          {isAdmin && (
                            <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEdit(o)}>
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {isAdmin && (
                            <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteId(o.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > 0 && (
          <div className="px-4 py-3 border-t bg-muted/10 text-xs text-muted-foreground flex justify-between items-center">
            <span>{filtered.length} order{filtered.length !== 1 ? "s" : ""}</span>
            <span className="font-semibold text-foreground">
              Total: {fmt(filtered.reduce((s, o) => s + Number(o.totalCost ?? 0), 0))}
            </span>
          </div>
        )}
      </div>

      {/* Create/Edit Dialog */}
      <Dialog open={open} onOpenChange={v => { if (!v) { setOpen(false); resetForm(); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Manufacturing Order" : "New Manufacturing Order"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 py-2">
            {/* Basic Info */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Order Information</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Order Code</Label>
                  <Input value={form.orderCode} onChange={e => setForm(p => ({ ...p, orderCode: e.target.value }))} placeholder="Auto-generated if blank" />
                </div>
                <div className="space-y-1.5">
                  <Label>Order Date <span className="text-destructive">*</span></Label>
                  <Input type="date" value={form.orderDate} onChange={e => setForm(p => ({ ...p, orderDate: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Contractor Name <span className="text-destructive">*</span></Label>
                  <Input value={form.contractorName} onChange={e => setForm(p => ({ ...p, contractorName: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Contact Person</Label>
                  <Input value={form.contactPerson} onChange={e => setForm(p => ({ ...p, contactPerson: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Contact Number</Label>
                  <Input value={form.contactNumber} onChange={e => setForm(p => ({ ...p, contactNumber: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Expected Completion</Label>
                  <Input type="date" value={form.expectedCompletionDate} onChange={e => setForm(p => ({ ...p, expectedCompletionDate: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Actual Completion</Label>
                  <Input type="date" value={form.actualCompletionDate} onChange={e => setForm(p => ({ ...p, actualCompletionDate: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={v => setForm(p => ({ ...p, status: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Priority</Label>
                  <Select value={form.priority} onValueChange={v => setForm(p => ({ ...p, priority: v }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{PRIORITIES.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* Product Selection */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Product <span className="text-destructive">*</span></p>
              <div className="space-y-3">
                <div className="space-y-1.5 relative">
                  <Label>Search Product (by name or SKU)</Label>
                  <Input
                    value={productSearch}
                    onChange={e => { setProductSearch(e.target.value); setShowProductDropdown(true); setForm(p => ({ ...p, productId: "", productName: "", sku: "", category: "", unit: "" })); }}
                    onFocus={() => setShowProductDropdown(true)}
                    placeholder="Type to search products…"
                  />
                  {showProductDropdown && filteredProducts.length > 0 && (
                    <div className="absolute z-50 w-full bg-popover border rounded-lg shadow-lg mt-1 max-h-48 overflow-y-auto">
                      {filteredProducts.map((p: any) => (
                        <button key={p.id} className="w-full text-left px-3 py-2 hover:bg-muted text-sm flex justify-between items-center"
                          onClick={() => selectProduct(p)}>
                          <span className="font-medium">{p.sku} — {p.name}</span>
                          <span className="text-xs text-muted-foreground">{p.category}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {form.productId && (
                  <div className="grid grid-cols-3 gap-3 p-3 bg-muted/30 rounded-lg border">
                    <div><p className="text-xs text-muted-foreground">Product Name</p><p className="text-sm font-medium">{form.productName}</p></div>
                    <div><p className="text-xs text-muted-foreground">SKU</p><p className="text-sm font-medium">{form.sku || "—"}</p></div>
                    <div><p className="text-xs text-muted-foreground">Category</p><p className="text-sm font-medium">{form.category || "—"}</p></div>
                    <div><p className="text-xs text-muted-foreground">Unit</p><p className="text-sm font-medium">{form.unit || "—"}</p></div>
                  </div>
                )}
              </div>
            </div>

            {/* Quantities & Cost */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Quantities & Cost (USD)</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Qty Ordered <span className="text-destructive">*</span></Label>
                  <Input type="number" min="1" value={form.qtyOrdered} onChange={e => setForm(p => ({ ...p, qtyOrdered: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Qty Completed</Label>
                  <Input type="number" min="0" value={form.qtyCompleted} onChange={e => setForm(p => ({ ...p, qtyCompleted: e.target.value }))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Unit Cost (USD)</Label>
                  <Input type="number" min="0" step="0.01" value={form.unitCost} onChange={e => setForm(p => ({ ...p, unitCost: e.target.value }))} placeholder="0.00" />
                </div>
                <div className="space-y-1.5">
                  <Label>Total Cost (auto)</Label>
                  <div className="flex items-center h-10 px-3 bg-muted/30 rounded-md border text-sm font-semibold text-primary">
                    {fmt(Number(form.qtyOrdered || 0) * Number(form.unitCost || 0))}
                  </div>
                </div>
              </div>
            </div>

            {/* Remarks */}
            <div className="space-y-1.5">
              <Label>Remarks</Label>
              <Textarea value={form.remarks} onChange={e => setForm(p => ({ ...p, remarks: e.target.value }))} rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setOpen(false); resetForm(); }}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending} className="bg-primary hover:bg-primary/90">
              {editing ? "Update Order" : "Create Order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receive to Inventory Dialog */}
      <Dialog open={!!receiveOrder} onOpenChange={v => { if (!v) setReceiveOrder(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowDownToLine className="h-5 w-5 text-teal-600" /> Receive to Inventory
            </DialogTitle>
          </DialogHeader>
          {receiveOrder && (
            <div className="space-y-4 py-2">
              <div className="p-3 bg-muted/30 rounded-lg border space-y-1">
                <p className="text-sm font-semibold">{receiveOrder.orderCode} — {receiveOrder.productName}</p>
                <p className="text-xs text-muted-foreground">Contractor: {receiveOrder.contractorName}</p>
                <div className="flex gap-4 mt-2 text-xs">
                  <span>Ordered: <strong>{receiveOrder.qtyOrdered}</strong></span>
                  <span>Completed: <strong>{receiveOrder.qtyCompleted ?? 0}</strong></span>
                  <span>Received: <strong>{receiveOrder.qtyReceived ?? 0}</strong></span>
                  <span className="text-teal-700 font-semibold">
                    Remaining: <strong>{Number(receiveOrder.qtyCompleted ?? 0) - Number(receiveOrder.qtyReceived ?? 0)}</strong>
                  </span>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Quantity to Receive <span className="text-destructive">*</span></Label>
                <Input type="number" min="1" max={Number(receiveOrder.qtyCompleted ?? 0) - Number(receiveOrder.qtyReceived ?? 0)}
                  value={receiveForm.qty} onChange={e => setReceiveForm(p => ({ ...p, qty: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Location / Warehouse</Label>
                <Input value={receiveForm.location} onChange={e => setReceiveForm(p => ({ ...p, location: e.target.value }))} placeholder="e.g. Warehouse A" />
              </div>
              <div className="space-y-1.5">
                <Label>Remark</Label>
                <Textarea value={receiveForm.remark} onChange={e => setReceiveForm(p => ({ ...p, remark: e.target.value }))} rows={2} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiveOrder(null)}>Cancel</Button>
            <Button onClick={handleReceive} disabled={receiveMutation.isPending} className="bg-teal-600 hover:bg-teal-700 text-white">
              <ArrowDownToLine className="h-4 w-4 mr-1.5" /> Confirm Receive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={deleteId !== null} onOpenChange={v => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Manufacturing Order?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone. The order record will be permanently removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate({ id: deleteId })} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
