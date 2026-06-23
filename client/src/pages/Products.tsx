import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuthContext } from "@/contexts/AuthContext";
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
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Search, Package, AlertTriangle, Loader2, Upload, MapPin, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, ArrowDownToLine, ArrowUpFromLine, Settings2 } from "lucide-react";
import BulkUploadModal from "@/components/BulkUploadModal";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";

type Product = {
  id: number; sku: string; name: string; description?: string | null;
  category?: string | null; unit?: string | null; currentStock: number;
  lowStockThreshold: number; imageUrl?: string | null;
};

const emptyForm = {
  sku: "", name: "", description: "", category: "", unit: "",
  currentStock: 0, lowStockThreshold: 10, imageUrl: "",
};

export default function Products() {
  const { isAdmin } = useAuthContext();
  const utils = trpc.useUtils();
  const { data: products = [], isLoading } = trpc.products.list.useQuery();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("__all__");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);

  // Expandable row state
  const [expandedProductId, setExpandedProductId] = useState<number | null>(null);
  const { data: activitySummary } = trpc.productLocations.activitySummary.useQuery(
    { productId: expandedProductId! },
    { enabled: expandedProductId !== null }
  );
  const { data: recentActivity = [] } = trpc.productLocations.recentActivity.useQuery(
    { productId: expandedProductId!, limit: 5 },
    { enabled: expandedProductId !== null }
  );

  // Location breakdown state
  const [locationProductId, setLocationProductId] = useState<number | null>(null);
  const [locationForm, setLocationForm] = useState({ locationName: "", quantity: "", remarks: "", locationType: "warehouse", retailerId: "" });
  const { data: retailers = [] } = trpc.retailers.list.useQuery();
  const { data: locationData = [] } = trpc.productLocations.list.useQuery(
    locationProductId !== null ? { productId: locationProductId } : undefined,
    { enabled: locationProductId !== null }
  );
  const upsertLocation = trpc.productLocations.upsert.useMutation({
    onSuccess: () => {
      utils.productLocations.list.invalidate();
      toast.success("Location saved");
      setLocationForm({ locationName: "", quantity: "", remarks: "", locationType: "warehouse", retailerId: "" });
    },
    onError: (e) => toast.error(e.message),
  });
  const deleteLocation = trpc.productLocations.delete.useMutation({
    onSuccess: () => { utils.productLocations.list.invalidate(); toast.success("Location removed"); },
    onError: (e) => toast.error(e.message),
  });
  const locationProduct = products.find(p => p.id === locationProductId);
  const allocatedStock = (locationData as any[]).reduce((sum: number, l: any) => sum + (l.quantity ?? 0), 0);
  const unallocatedStock = (locationProduct?.currentStock ?? 0) - allocatedStock;

  const createMutation = trpc.products.create.useMutation({
    onSuccess: () => { utils.products.list.invalidate(); toast.success("Product created"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.products.update.useMutation({
    onSuccess: () => { utils.products.list.invalidate(); toast.success("Product updated"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.products.delete.useMutation({
    onSuccess: () => { utils.products.list.invalidate(); toast.success("Product deleted"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => { setEditing(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      sku: p.sku, name: p.name, description: p.description ?? "",
      category: p.category ?? "", unit: p.unit ?? "",
      currentStock: p.currentStock, lowStockThreshold: p.lowStockThreshold,
      imageUrl: p.imageUrl ?? "",
    });
    setOpen(true);
  };

  const handleSave = () => {
    const payload = {
      ...form,
      currentStock: Number(form.currentStock),
      lowStockThreshold: Number(form.lowStockThreshold),
      imageUrl: form.imageUrl || undefined,
      description: form.description || undefined,
      category: form.category || undefined,
      unit: form.unit || undefined,
    };
    if (editing) {
      updateMutation.mutate({ id: editing.id, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleSaveLocation = () => {
    if (!locationProductId || !locationForm.locationName || !locationForm.quantity) {
      toast.error("Location name and quantity are required.");
      return;
    }
    upsertLocation.mutate({
      productId: locationProductId,
      locationName: locationForm.locationName,
      quantity: Number(locationForm.quantity),
      remarks: locationForm.remarks || undefined,
      locationType: locationForm.locationType || undefined,
      retailerId: locationForm.retailerId ? Number(locationForm.retailerId) : undefined,
    });
  };

  const categories = useMemo(() => {
    const cats = new Set<string>();
    products.forEach(p => { if (p.category) cats.add(p.category); });
    return Array.from(cats).sort();
  }, [products]);

  const filtered = useMemo(() => products.filter(p => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase()) ||
      (p.category ?? "").toLowerCase().includes(search.toLowerCase());
    const matchCategory = categoryFilter === "__all__" || p.category === categoryFilter;
    const matchLowStock = !lowStockOnly || p.currentStock <= p.lowStockThreshold;
    return matchSearch && matchCategory && matchLowStock;
  }), [products, search, categoryFilter, lowStockOnly]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Products</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage your product catalog</p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}
              className="gap-2 border-[#18B7B5] text-[#18B7B5] hover:bg-[#18B7B5] hover:text-white">
              <Upload className="h-4 w-4" /> Bulk Upload
            </Button>
            <Button onClick={openCreate} size="sm" style={{ background: "#18B7B5", color: "white" }} className="hover:opacity-90 gap-1">
              <Plus className="h-4 w-4" /> Add Product
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, SKU, category..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="pl-9"
          />
        </div>
        <Select value={categoryFilter} onValueChange={(v) => { setCategoryFilter(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="All Categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All Categories</SelectItem>
            {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button
          variant={lowStockOnly ? "default" : "outline"}
          size="sm"
          className={lowStockOnly ? "bg-amber-500 hover:bg-amber-600 text-white border-0" : ""}
          onClick={() => { setLowStockOnly(v => !v); setPage(1); }}
        >
          <AlertTriangle className="h-3.5 w-3.5 mr-1" /> Low Stock Only
        </Button>
        <Badge variant="outline" className="text-muted-foreground">
          {filtered.length} products
        </Badge>
      </div>

      <Card className="border-0 shadow-sm">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
              <Package className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm">No products found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Unit</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead className="text-right">Threshold</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-8"></TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((p) => {
                  const isLow = p.currentStock <= p.lowStockThreshold;
                  return (
                    <>
                    <TableRow key={p.id} className="cursor-pointer hover:bg-slate-50/80" onClick={() => setExpandedProductId(expandedProductId === p.id ? null : p.id)}>
                      <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {p.imageUrl ? (
                            <img src={p.imageUrl} alt={p.name} className="h-7 w-7 rounded object-cover border" />
                          ) : (
                            <div className="h-7 w-7 rounded bg-slate-100 flex items-center justify-center">
                              <Package className="h-3.5 w-3.5 text-slate-400" />
                            </div>
                          )}
                          {p.name}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{p.category ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{p.unit ?? "—"}</TableCell>
                      <TableCell className="text-right font-medium">{p.currentStock.toLocaleString()}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{p.lowStockThreshold}</TableCell>
                      <TableCell>
                        {isLow ? (
                          <Badge variant="outline" className="border-amber-300 text-amber-700 bg-amber-50 gap-1">
                            <AlertTriangle className="h-3 w-3" /> Low
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-emerald-300 text-emerald-700 bg-emerald-50">OK</Badge>
                        )}
                      </TableCell>
                      <TableCell className="w-8">
                        {expandedProductId === p.id
                          ? <ChevronUp className="h-4 w-4 text-muted-foreground" />
                          : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                      </TableCell>
                      <TableCell className="text-right" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost" size="icon" className="h-8 w-8 text-blue-500 hover:text-blue-600"
                            title="View/Edit Locations"
                            onClick={() => { setLocationProductId(p.id); setLocationForm({ locationName: "", quantity: "", remarks: "", locationType: "warehouse", retailerId: "" }); }}
                          >
                            <MapPin className="h-3.5 w-3.5" />
                          </Button>
                          {isAdmin && (
                            <>
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(p)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteId(p.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                    {expandedProductId === p.id && (
                      <TableRow key={`${p.id}-exp`} className="bg-slate-50/70 hover:bg-slate-50/70">
                        <TableCell colSpan={9} className="p-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Activity Summary</p>
                              {activitySummary ? (
                                <div className="grid grid-cols-3 gap-2">
                                  <div className="bg-white rounded-lg p-3 border text-center">
                                    <p className="text-lg font-bold text-emerald-600">{(activitySummary as any).totalIn ?? 0}</p>
                                    <p className="text-xs text-muted-foreground">Total IN</p>
                                  </div>
                                  <div className="bg-white rounded-lg p-3 border text-center">
                                    <p className="text-lg font-bold text-blue-600">{(activitySummary as any).totalOut ?? 0}</p>
                                    <p className="text-xs text-muted-foreground">Total OUT</p>
                                  </div>
                                  <div className="bg-white rounded-lg p-3 border text-center">
                                    <p className="text-lg font-bold text-amber-600">{(activitySummary as any).totalAdjustments ?? 0}</p>
                                    <p className="text-xs text-muted-foreground">Adjustments</p>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading...
                                </div>
                              )}
                            </div>
                            <div>
                              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Recent Activity</p>
                              {(recentActivity as any[]).length === 0 ? (
                                <p className="text-xs text-muted-foreground">No activity recorded yet</p>
                              ) : (
                                <div className="space-y-1.5">
                                  {(recentActivity as any[]).map((a, i) => (
                                    <div key={i} className="flex items-center gap-2 text-xs">
                                      {a.type === 'in' ? (
                                        <ArrowDownToLine className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                      ) : a.type === 'out' ? (
                                        <ArrowUpFromLine className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                                      ) : (
                                        <Settings2 className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                      )}
                                      <span className="font-medium capitalize">{a.type}</span>
                                      <span className="text-muted-foreground">Qty: {a.quantity}</span>
                                      {a.location && <span className="text-muted-foreground">· {a.location}</span>}
                                      <span className="text-muted-foreground ml-auto">{a.date ? new Date(a.date).toLocaleDateString() : ""}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                    </>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
        {/* Pagination */}
        {filtered.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>Rows per page:</span>
              <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
                <SelectTrigger className="h-7 w-16 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[10, 25, 50, 100].map(n => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <span>Showing {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} of {filtered.length} products</span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon" className="h-7 w-7" disabled={safePage <= 1} onClick={() => setPage(p => p - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs">{safePage} / {totalPages}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" disabled={safePage >= totalPages} onClick={() => setPage(p => p + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Location Breakdown Dialog */}
      <Dialog open={locationProductId !== null} onOpenChange={(v) => { if (!v) setLocationProductId(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-blue-500" />
              Location Breakdown — {locationProduct?.name ?? ""}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {/* Summary */}
            <div className="grid grid-cols-3 gap-2 mb-1">
              <div className="bg-slate-50 rounded-lg px-3 py-2 text-center">
                <p className="text-xs text-muted-foreground">Total Stock</p>
                <p className="font-semibold text-sm">{locationProduct?.currentStock.toLocaleString() ?? 0}</p>
              </div>
              <div className="bg-emerald-50 rounded-lg px-3 py-2 text-center">
                <p className="text-xs text-muted-foreground">Allocated</p>
                <p className="font-semibold text-sm text-emerald-700">{allocatedStock.toLocaleString()}</p>
              </div>
              <div className={`rounded-lg px-3 py-2 text-center ${unallocatedStock < 0 ? 'bg-red-50' : 'bg-blue-50'}`}>
                <p className="text-xs text-muted-foreground">Unallocated</p>
                <p className={`font-semibold text-sm ${unallocatedStock < 0 ? 'text-red-600' : 'text-blue-700'}`}>{unallocatedStock.toLocaleString()}</p>
              </div>
            </div>
            {unallocatedStock < 0 && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700 mb-1">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                Allocated stock exceeds total stock. Please reconcile location quantities.
              </div>
            )}

            {/* Location list */}
            {locationData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No locations set yet. Add one below.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Location</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead>Remarks</TableHead>
                    {isAdmin && <TableHead />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(locationData as any[]).map((loc) => (
                    <TableRow key={loc.id}>
                      <TableCell className="font-medium">{loc.locationName}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs capitalize">{loc.locationType ?? "warehouse"}</Badge>
                      </TableCell>
                      <TableCell className="text-right">{loc.quantity.toLocaleString()}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">{loc.remarks ?? "—"}</TableCell>
                      {isAdmin && (
                        <TableCell className="text-right">
                          <Button
                            variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive"
                            onClick={() => deleteLocation.mutate({ id: loc.id })}
                            disabled={deleteLocation.isPending}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {/* Add/update location form (admin only) */}
            {isAdmin && (
              <div className="border-t pt-4 space-y-3">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Add / Update Location</p>
                {/* Location type chips */}
                <div className="flex gap-1.5 flex-wrap">
                  {["warehouse", "retailer", "transit", "other"].map(t => (
                    <button key={t} type="button"
                      onClick={() => setLocationForm(f => ({ ...f, locationType: t }))}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                        locationForm.locationType === t
                          ? "bg-[#18B7B5] text-white border-[#18B7B5]"
                          : "bg-white text-muted-foreground border-slate-200 hover:border-[#18B7B5]"
                      }`}
                    >{t.charAt(0).toUpperCase() + t.slice(1)}</button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Location Name *</Label>
                    <Input
                      value={locationForm.locationName}
                      onChange={(e) => setLocationForm(f => ({ ...f, locationName: e.target.value }))}
                      placeholder="e.g. Warehouse A"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Quantity *</Label>
                    <Input
                      type="number" min={0}
                      value={locationForm.quantity}
                      onChange={(e) => setLocationForm(f => ({ ...f, quantity: e.target.value }))}
                      placeholder="0"
                    />
                  </div>
                  {locationForm.locationType === "retailer" && (
                    <div className="col-span-2 space-y-1">
                      <Label className="text-xs">Retailer</Label>
                      <Select value={locationForm.retailerId} onValueChange={v => setLocationForm(f => ({ ...f, retailerId: v }))}>
                        <SelectTrigger><SelectValue placeholder="Select retailer" /></SelectTrigger>
                        <SelectContent>
                          {(retailers as any[]).map((r: any) => (
                            <SelectItem key={r.id} value={String(r.id)}>{r.name} {r.code ? `(${r.code})` : ""}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="col-span-2 space-y-1">
                    <Label className="text-xs">Remarks</Label>
                    <Input
                      value={locationForm.remarks}
                      onChange={(e) => setLocationForm(f => ({ ...f, remarks: e.target.value }))}
                      placeholder="Optional notes"
                    />
                  </div>
                </div>
                <Button size="sm" onClick={handleSaveLocation} disabled={upsertLocation.isPending} className="w-full">
                  {upsertLocation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Save Location
                </Button>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLocationProductId(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create/Edit Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Product" : "Add Product"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">
            <div className="space-y-2">
              <Label>SKU *</Label>
              <Input value={form.sku} onChange={(e) => setForm(f => ({ ...f, sku: e.target.value }))} placeholder="e.g. SKU-001" />
            </div>
            <div className="space-y-2">
              <Label>Name *</Label>
              <Input value={form.name} onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Product name" />
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Input value={form.category} onChange={(e) => setForm(f => ({ ...f, category: e.target.value }))} placeholder="e.g. Electronics" />
            </div>
            <div className="space-y-2">
              <Label>Unit</Label>
              <Input value={form.unit} onChange={(e) => setForm(f => ({ ...f, unit: e.target.value }))} placeholder="e.g. pcs, kg, box" />
            </div>
            <div className="space-y-2">
              <Label>Current Stock</Label>
              <Input type="number" value={form.currentStock} onChange={(e) => setForm(f => ({ ...f, currentStock: Number(e.target.value) }))} />
            </div>
            <div className="space-y-2">
              <Label>Low Stock Threshold</Label>
              <Input type="number" value={form.lowStockThreshold} onChange={(e) => setForm(f => ({ ...f, lowStockThreshold: Number(e.target.value) }))} />
            </div>
            <div className="col-span-2 space-y-2">
              <Label>Image URL</Label>
              <Input value={form.imageUrl} onChange={(e) => setForm(f => ({ ...f, imageUrl: e.target.value }))} placeholder="https://..." />
            </div>
            <div className="col-span-2 space-y-2">
              <Label>Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))} rows={2} placeholder="Optional description" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isPending || !form.sku || !form.name}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {editing ? "Save Changes" : "Create Product"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Upload Modal */}
      <BulkUploadModal open={bulkOpen} onClose={() => setBulkOpen(false)} onSuccess={() => { setBulkOpen(false); }} />

      {/* Delete Confirm */}
      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Product?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">This action cannot be undone. The product and its history will be permanently removed.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteId && deleteMutation.mutate({ id: deleteId })} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
