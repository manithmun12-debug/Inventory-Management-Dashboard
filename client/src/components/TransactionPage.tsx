import { useState, useCallback, useMemo } from "react";
import { useAuthContext } from "@/contexts/AuthContext";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Download, Loader2, ArrowDownToLine, ArrowUpFromLine } from "lucide-react";

type TxRow = {
  id: number; productId: number; quantity: number;
  transactionDate: string | Date; location?: string | null;
  remarks?: string | null; actor?: string | null; createdAt: Date;
  // OUT only
  retailerName?: string | null;
  retailerLocation?: string | null;
};

type Props = {
  type: "in" | "out";
};

const emptyForm = {
  productId: "", quantity: "", transactionDate: new Date().toISOString().split("T")[0],
  location: "", remarks: "",
  // OUT only
  retailerName: "", retailerLocation: "",
};

export default function TransactionPage({ type }: Props) {
  const { isAdmin } = useAuthContext();
  const utils = trpc.useUtils();
  const { data: products = [] } = trpc.products.list.useQuery();
  // Retailers for OUT dropdown
  const { data: retailersRaw = [] } = trpc.retailers.list.useQuery(undefined, { enabled: type === "out" });
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  // IN-only: location filter
  const [locationFilter, setLocationFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TxRow | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const inQueryInput = useMemo(() => ({
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    location: locationFilter || undefined,
  }), [dateFrom, dateTo, locationFilter]);

  const outQueryInput = useMemo(() => ({
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  }), [dateFrom, dateTo]);

  const inQuery = trpc.inTransactions.list.useQuery(inQueryInput, { enabled: type === "in" });
  const outQuery = trpc.outTransactions.list.useQuery(outQueryInput, { enabled: type === "out" });

  // Unique locations from IN transactions for the filter dropdown
  const allInLocations = useMemo(() => {
    if (type !== "in") return [];
    const locs = new Set<string>();
    (inQuery.data ?? []).forEach(r => { if (r.location) locs.add(r.location); });
    return Array.from(locs).sort();
  }, [inQuery.data, type]);
  const txData: TxRow[] = (type === "in" ? inQuery.data : outQuery.data) ?? [];
  const isLoading = type === "in" ? inQuery.isLoading : outQuery.isLoading;

  const createIn = trpc.inTransactions.create.useMutation({
    onSuccess: () => { utils.inTransactions.list.invalidate(); utils.products.list.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Transaction created"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const updateIn = trpc.inTransactions.update.useMutation({
    onSuccess: () => { utils.inTransactions.list.invalidate(); utils.products.list.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Transaction updated"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const deleteIn = trpc.inTransactions.delete.useMutation({
    onSuccess: () => { utils.inTransactions.list.invalidate(); utils.products.list.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Deleted"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });
  const createOut = trpc.outTransactions.create.useMutation({
    onSuccess: () => { utils.outTransactions.list.invalidate(); utils.products.list.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Transaction created"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const updateOut = trpc.outTransactions.update.useMutation({
    onSuccess: () => { utils.outTransactions.list.invalidate(); utils.products.list.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Transaction updated"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const deleteOut = trpc.outTransactions.delete.useMutation({
    onSuccess: () => { utils.outTransactions.list.invalidate(); utils.products.list.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Deleted"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => { setEditing(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (row: TxRow) => {
    setEditing(row);
    const d = row.transactionDate instanceof Date
      ? row.transactionDate.toISOString().split("T")[0]
      : String(row.transactionDate).split("T")[0];
    setForm({
      productId: String(row.productId),
      quantity: String(row.quantity),
      transactionDate: d,
      location: row.location ?? "",
      remarks: row.remarks ?? "",
      retailerName: row.retailerName ?? "",
      retailerLocation: row.retailerLocation ?? "",
    });
    setOpen(true);
  };

  // When retailer is selected in OUT form, auto-fill retailerLocation
  const handleRetailerSelect = (retailerName: string) => {
    const retailer = (retailersRaw as any[]).find((r) => r.name === retailerName);
    setForm(f => ({
      ...f,
      retailerName,
      retailerLocation: retailer?.location ?? "",
    }));
  };

  const handleSave = useCallback(() => {
    if (!form.productId || !form.quantity || !form.transactionDate) {
      toast.error("Product, quantity, and date are required.");
      return;
    }
    const payload: any = {
      productId: Number(form.productId),
      quantity: Number(form.quantity),
      transactionDate: form.transactionDate,
      location: form.location || undefined,
      remarks: form.remarks || undefined,
    };
    if (type === "out") {
      payload.retailerName = form.retailerName || undefined;
      payload.retailerLocation = form.retailerLocation || undefined;
    }
    if (editing) {
      if (type === "in") updateIn.mutate({ id: editing.id, ...payload });
      else updateOut.mutate({ id: editing.id, ...payload });
    } else {
      if (type === "in") createIn.mutate(payload);
      else createOut.mutate(payload);
    }
  }, [form, editing, type]);

  const handleDelete = useCallback(() => {
    if (!deleteId) return;
    if (type === "in") deleteIn.mutate({ id: deleteId });
    else deleteOut.mutate({ id: deleteId });
  }, [deleteId, type]);

  const exportCSV = () => {
    const headers = type === "out"
      ? ["ID", "Product", "Quantity", "Date", "Location", "Retailer", "Retailer Location", "Remarks", "Actor"]
      : ["ID", "Product", "Quantity", "Date", "Location", "Remarks", "Actor"];
    const rows = txData.map(r => {
      const prod = products.find(p => p.id === r.productId);
      const d = r.transactionDate instanceof Date
        ? r.transactionDate.toISOString().split("T")[0]
        : String(r.transactionDate).split("T")[0];
      if (type === "out") {
        return [r.id, prod?.name ?? r.productId, r.quantity, d, r.location ?? "", r.retailerName ?? "", r.retailerLocation ?? "", r.remarks ?? "", r.actor ?? ""].join(",");
      }
      return [r.id, prod?.name ?? r.productId, r.quantity, d, r.location ?? "", r.remarks ?? "", r.actor ?? ""].join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${type}_transactions_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isPending = createIn.isPending || updateIn.isPending || createOut.isPending || updateOut.isPending;
  const isDeleting = deleteIn.isPending || deleteOut.isPending;
  const title = type === "in" ? "IN Transactions" : "OUT Transactions";
  const Icon = type === "in" ? ArrowDownToLine : ArrowUpFromLine;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Icon className="h-6 w-6" /> {title}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {type === "in" ? "Record stock received into inventory" : "Record stock dispatched from inventory"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={exportCSV}>
              <Download className="h-4 w-4 mr-2" /> Export CSV
            </Button>
          )}
          {isAdmin && (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4 mr-2" /> Add
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Label className="text-sm whitespace-nowrap">From</Label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-40" />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-sm whitespace-nowrap">To</Label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-40" />
        </div>
        {/* IN-only: location filter */}
        {type === "in" && (
          <div className="flex items-center gap-2">
            <Label className="text-sm whitespace-nowrap">Location</Label>
            <Select value={locationFilter || "__all__"} onValueChange={(v) => setLocationFilter(v === "__all__" ? "" : v)}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="All Locations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Locations</SelectItem>
                {allInLocations.map(loc => (
                  <SelectItem key={loc} value={loc}>{loc}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {(dateFrom || dateTo || locationFilter) && (
          <Button variant="ghost" size="sm" onClick={() => { setDateFrom(""); setDateTo(""); setLocationFilter(""); }}>
            Clear
          </Button>
        )}
        <Badge variant="outline" className="text-muted-foreground ml-auto">{txData.length} records</Badge>
      </div>

      <Card className="border-0 shadow-sm">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : txData.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
              <Icon className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm">No transactions found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-muted-foreground text-xs">#</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Location</TableHead>
                  {type === "out" && <TableHead>Retailer</TableHead>}
                  {type === "out" && <TableHead>Retailer Location</TableHead>}
                  <TableHead>Remarks</TableHead>
                  <TableHead>Actor</TableHead>
                  {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {txData.map((row) => {
                  const prod = products.find(p => p.id === row.productId);
                  const d = row.transactionDate instanceof Date
                    ? row.transactionDate.toISOString().split("T")[0]
                    : String(row.transactionDate).split("T")[0];
                  return (
                    <TableRow key={row.id}>
                      <TableCell className="text-muted-foreground text-xs">#{row.id}</TableCell>
                      <TableCell className="font-medium">{prod?.name ?? `Product #${row.productId}`}</TableCell>
                      <TableCell className="text-right font-medium">{row.quantity.toLocaleString()}</TableCell>
                      <TableCell>{d}</TableCell>
                      <TableCell className="text-muted-foreground">{row.location ?? "—"}</TableCell>
                      {type === "out" && <TableCell className="text-muted-foreground">{row.retailerName ?? "—"}</TableCell>}
                      {type === "out" && <TableCell className="text-muted-foreground">{row.retailerLocation ?? "—"}</TableCell>}
                      <TableCell className="text-muted-foreground max-w-[150px] truncate">{row.remarks ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">{row.actor ?? "—"}</TableCell>
                      {isAdmin && (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(row)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteId(row.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={open} onOpenChange={(v) => { if (!isPending) setOpen(v); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${title.slice(0, -1)}` : `Add ${title.slice(0, -1)}`}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Product *</Label>
              <Select value={form.productId} onValueChange={(v) => setForm(f => ({ ...f, productId: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a product" />
                </SelectTrigger>
                <SelectContent>
                  {products.map(p => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name} <span className="text-muted-foreground text-xs ml-1">({p.sku})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Quantity *</Label>
                <Input type="number" min={1} value={form.quantity} onChange={(e) => setForm(f => ({ ...f, quantity: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Date *</Label>
                <Input type="date" value={form.transactionDate} onChange={(e) => setForm(f => ({ ...f, transactionDate: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Location</Label>
              <Input value={form.location} onChange={(e) => setForm(f => ({ ...f, location: e.target.value }))} placeholder="e.g. Warehouse A" />
            </div>
            {/* OUT-only: Retailer fields */}
            {type === "out" && (
              <>
                <div className="space-y-2">
                  <Label>Retailer</Label>
                  <Select value={form.retailerName || "__none__"} onValueChange={(v) => handleRetailerSelect(v === "__none__" ? "" : v)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select retailer (optional)" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— None —</SelectItem>
                      {(retailersRaw as any[]).map((r) => (
                        <SelectItem key={r.id} value={r.name}>{r.name}{r.code ? ` (${r.code})` : ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Retailer Location</Label>
                  <Input
                    value={form.retailerLocation}
                    onChange={(e) => setForm(f => ({ ...f, retailerLocation: e.target.value }))}
                    placeholder="Auto-filled from retailer or enter manually"
                  />
                </div>
              </>
            )}
            <div className="space-y-2">
              <Label>Remarks</Label>
              <Textarea value={form.remarks} onChange={(e) => setForm(f => ({ ...f, remarks: e.target.value }))} rows={2} placeholder="Optional notes" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={isPending}>Cancel</Button>
            <Button onClick={handleSave} disabled={isPending}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {editing ? "Save Changes" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete Transaction?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">This will reverse the stock change and cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
              {isDeleting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
