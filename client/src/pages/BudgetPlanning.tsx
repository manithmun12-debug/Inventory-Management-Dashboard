import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  LineChart, Line, ResponsiveContainer
} from "recharts";
import { Plus, Pencil, Trash2, Download, Loader2, DollarSign, Tag, FileText, PowerOff, Power, Search, FileBarChart, Building2, Calendar, AlertTriangle } from "lucide-react";
import * as XLSX from "xlsx";

// ─── Types ────────────────────────────────────────────────────────────────────
type BudgetSetup = {
  id: number; category: string; period: string;
  allocatedAmount: string; notes?: string | null; actor?: string | null; createdAt: Date;
  retailerId?: number | null; scheduleId?: number | null;
  status?: string | null; remarks?: string | null;
};
type Retailer = { id: number; name: string; location?: string | null };
type Schedule = { id: number; title: string; scheduledDate: string | Date; retailerId?: number | null };
type BudgetActual = {
  id: number; budgetSetupId?: number | null; category: string; period: string;
  actualAmount: string; description?: string | null; usageDate: string | Date;
  actor?: string | null; createdAt: Date;
};
type BudgetCategory = {
  id: number; name: string; isActive: number | boolean; createdAt: Date;
};

const emptySetup = { category: "", period: "", allocatedAmount: "", notes: "", retailerId: "", scheduleId: "", status: "Planned", remarks: "" };
const emptyActual = { budgetSetupId: "", category: "", period: "", actualAmount: "", description: "", usageDate: new Date().toISOString().split("T")[0] };

// ─── Budget Categories Tab ────────────────────────────────────────────────────
function BudgetCategoriesTab() {
  const { isAdmin } = useAuthContext();
  const utils = trpc.useUtils();
  const { data: categories = [], isLoading } = trpc.budgetCategories.list.useQuery({ activeOnly: false });
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetCategory | null>(null);
  const [form, setForm] = useState({ name: "" });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [deactivateId, setDeactivateId] = useState<number | null>(null);

  const createMutation = trpc.budgetCategories.create.useMutation({
    onSuccess: () => { utils.budgetCategories.list.invalidate(); toast.success("Category created"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.budgetCategories.update.useMutation({
    onSuccess: () => { utils.budgetCategories.list.invalidate(); toast.success("Category updated"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const toggleMutation = trpc.budgetCategories.toggle.useMutation({
    onSuccess: () => { utils.budgetCategories.list.invalidate(); toast.success("Status updated"); setDeactivateId(null); },
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.budgetCategories.delete.useMutation({
    onSuccess: () => { utils.budgetCategories.list.invalidate(); toast.success("Category deleted"); setDeleteId(null); },
    onError: (e) => {
      if (e.message === "CATEGORY_IN_USE") {
        toast.error("Cannot delete: this category is used in budget records. Deactivate it instead.");
      } else {
        toast.error(e.message);
      }
      setDeleteId(null);
    },
  });

  const openCreate = () => { setEditing(null); setForm({ name: "" }); setOpen(true); };
  const openEdit = (c: BudgetCategory) => { setEditing(c); setForm({ name: c.name }); setOpen(true); };
  const handleSave = () => {
    if (!form.name.trim()) { toast.error("Category name is required."); return; }
    if (editing) updateMutation.mutate({ id: editing.id, name: form.name.trim() });
    else createMutation.mutate({ name: form.name.trim() });
  };

  const filtered = categories.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search categories..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {isAdmin && (
          <Button size="sm" onClick={openCreate}><Plus className="h-4 w-4 mr-2" /> Add Category</Button>
        )}
      </div>

      <Card className="border-0 shadow-sm">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-muted-foreground">
              <Tag className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm">No categories found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Category Name</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((c, i) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-muted-foreground text-sm">{i + 1}</TableCell>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell>
                      {c.isActive ? (
                        <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">Active</Badge>
                      ) : (
                        <Badge variant="secondary" className="bg-gray-100 text-gray-500">Inactive</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {new Date(c.createdAt).toLocaleDateString()}
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(c)} title="Edit">
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost" size="icon" className="h-8 w-8"
                            onClick={() => setDeactivateId(c.id)}
                            title={c.isActive ? "Deactivate" : "Activate"}
                          >
                            {c.isActive ? <PowerOff className="h-3.5 w-3.5 text-amber-500" /> : <Power className="h-3.5 w-3.5 text-emerald-500" />}
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteId(c.id)} title="Delete">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Add/Edit Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{editing ? "Edit Category" : "Add Category"}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-2">
              <Label>Category Name *</Label>
              <Input value={form.name} onChange={e => setForm({ name: e.target.value })} placeholder="e.g. Installation" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending}>
              {(createMutation.isPending || updateMutation.isPending) && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              {editing ? "Save" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deactivate/Activate Confirm */}
      {deactivateId !== null && (() => {
        const cat = categories.find(c => c.id === deactivateId);
        const isActive = cat?.isActive;
        return (
          <Dialog open onOpenChange={() => setDeactivateId(null)}>
            <DialogContent className="max-w-sm">
              <DialogHeader><DialogTitle>{isActive ? "Deactivate Category?" : "Activate Category?"}</DialogTitle></DialogHeader>
              <p className="text-sm text-muted-foreground">
                {isActive
                  ? `"${cat?.name}" will be hidden from budget dropdowns but existing records will remain linked.`
                  : `"${cat?.name}" will be available again in budget dropdowns.`}
              </p>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDeactivateId(null)}>Cancel</Button>
                <Button
                  variant={isActive ? "destructive" : "default"}
                  onClick={() => toggleMutation.mutate({ id: deactivateId, isActive: !isActive })}
                  disabled={toggleMutation.isPending}
                >
                  {toggleMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                  {isActive ? "Deactivate" : "Activate"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        );
      })()}

      {/* Delete Confirm */}
      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete Category?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            This will permanently delete the category. If it is already used in budget records, deletion will be blocked — deactivate it instead.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteId && deleteMutation.mutate({ id: deleteId })} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/// ─── Budget Setup Tab ────────────────────────────────────────────────────────
function BudgetSetupTab({ onManageCategories }: { onManageCategories?: () => void }) {
  const { isAdmin } = useAuthContext();
  const utils = trpc.useUtils();
  const { data: setups = [], isLoading } = trpc.budget.listSetups.useQuery();
  const { data: categories = [] } = trpc.budgetCategories.list.useQuery({ activeOnly: true });
  const { data: retailers = [] } = trpc.retailers.list.useQuery({ search: "", status: "" }) as { data: Retailer[] };
  const { data: schedules = [] } = trpc.schedules.list.useQuery({ search: "", status: "" }) as { data: Schedule[] };
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetSetup | null>(null);
  const [form, setForm] = useState(emptySetup);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const createMutation = trpc.budget.createSetup.useMutation({
    onSuccess: () => { utils.budget.listSetups.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Budget setup created"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.budget.updateSetup.useMutation({
    onSuccess: () => { utils.budget.listSetups.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Updated"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.budget.deleteSetup.useMutation({
    onSuccess: () => { utils.budget.listSetups.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Deleted"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => { setEditing(null); setForm(emptySetup); setOpen(true); };
  const openEdit = (s: BudgetSetup) => {
    setEditing(s);
    setForm({
      category: s.category, period: s.period, allocatedAmount: String(s.allocatedAmount),
      notes: s.notes ?? "", retailerId: s.retailerId ? String(s.retailerId) : "",
      scheduleId: s.scheduleId ? String(s.scheduleId) : "",
      status: s.status ?? "Planned", remarks: s.remarks ?? ""
    });
    setOpen(true);
  };

  const handleSave = () => {
    if (!form.category || !form.period || !form.allocatedAmount) { toast.error("Category, period, and amount are required."); return; }
    const payload = {
      ...form,
      retailerId: form.retailerId ? Number(form.retailerId) : undefined,
      scheduleId: form.scheduleId ? Number(form.scheduleId) : undefined,
      remarks: form.remarks || undefined,
    };
    if (editing) updateMutation.mutate({ id: editing.id, ...payload });
    else createMutation.mutate(payload);
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="flex justify-end">
          <Button size="sm" onClick={openCreate}><Plus className="h-4 w-4 mr-2" /> Add Budget</Button>
        </div>
      )}
      <Card className="border-0 shadow-sm">
        <CardContent className="p-0">
          {isLoading ? <div className="flex items-center justify-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead className="text-right">Allocated Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Retailer</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead>Actor</TableHead>
                  {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {setups.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground py-8">No budget setups yet</TableCell></TableRow>
                ) : setups.map(s => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.category}</TableCell>
                    <TableCell>{s.period}</TableCell>
                    <TableCell className="text-right font-mono">${Number(s.allocatedAmount).toLocaleString("en", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell>
                      <Badge variant={s.status === "Completed" ? "default" : s.status === "Over Budget" ? "destructive" : "secondary"}
                        className={s.status === "Completed" ? "bg-emerald-100 text-emerald-700" : s.status === "Active" ? "bg-blue-100 text-blue-700" : ""}>
                        {s.status ?? "Planned"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {retailers.find((r: Retailer) => r.id === s.retailerId)?.name ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">{s.notes ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{s.actor ?? "—"}</TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(s)}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteId(s.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editing ? "Edit Budget" : "Add Budget"}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Category *</Label>
                  {isAdmin && onManageCategories && (
                    <button type="button" onClick={onManageCategories} className="text-xs text-primary hover:underline">Manage Categories</button>
                  )}
                </div>
                <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select a category" /></SelectTrigger>
                  <SelectContent>
                    {categories.length === 0 ? (
                      <SelectItem value="_none" disabled>No active categories</SelectItem>
                    ) : categories.map((c: BudgetCategory) => (
                      <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Planned", "Active", "Completed", "On Hold", "Over Budget"].map(s => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Period *</Label>
                <Input value={form.period} onChange={e => setForm(f => ({ ...f, period: e.target.value }))} placeholder="e.g. 2024-Q1 or 2024-01" />
              </div>
              <div className="space-y-2">
                <Label>Allocated Amount *</Label>
                <Input type="number" step="0.01" value={form.allocatedAmount} onChange={e => setForm(f => ({ ...f, allocatedAmount: e.target.value }))} placeholder="0.00" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> Retailer (optional)</Label>
                <Select value={form.retailerId || "_none"} onValueChange={v => setForm(f => ({ ...f, retailerId: v === "_none" ? "" : v }))}>
                  <SelectTrigger><SelectValue placeholder="Select retailer" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">None</SelectItem>
                    {retailers.map((r: Retailer) => (
                      <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> Schedule (optional)</Label>
                <Select value={form.scheduleId || "_none"} onValueChange={v => setForm(f => ({ ...f, scheduleId: v === "_none" ? "" : v }))}>
                  <SelectTrigger><SelectValue placeholder="Select schedule" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">None</SelectItem>
                    {schedules.map((s: Schedule) => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2"><Label>Notes</Label><Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} /></div>
            <div className="space-y-2"><Label>Remarks</Label><Textarea value={form.remarks} onChange={e => setForm(f => ({ ...f, remarks: e.target.value }))} rows={2} placeholder="Additional remarks..." /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isPending}>{isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}{editing ? "Save" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete Budget Setup?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">This cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteId && deleteMutation.mutate({ id: deleteId })} disabled={deleteMutation.isPending}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Actual Usage Tab ─────────────────────────────────────────────────────────
function ActualUsageTab({ onManageCategories }: { onManageCategories?: () => void }) {
  const { isAdmin } = useAuthContext();
  const utils = trpc.useUtils();
  const { data: actuals = [], isLoading } = trpc.budget.listActuals.useQuery();
  const { data: categories = [] } = trpc.budgetCategories.list.useQuery({ activeOnly: true });
  const { data: setups = [] } = trpc.budget.listSetups.useQuery();
  const { data: retailers = [] } = trpc.retailers.list.useQuery({ search: "", status: "" }) as { data: Retailer[] };
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetActual | null>(null);
  const [form, setForm] = useState({ ...emptyActual, retailerId: "", retailerName: "", retailerCode: "" });
  const [deleteId, setDeleteId] = useState<number | null>(null);

  // Compute planned budget for selected category+period to show over-budget warning
  const plannedBudget = useMemo(() => {
    if (!form.category || !form.period) return 0;
    return (setups as any[]).filter((s: any) => s.category === form.category && s.period === form.period)
      .reduce((sum: number, s: any) => sum + Number(s.allocatedAmount ?? 0), 0);
  }, [setups, form.category, form.period]);

  const totalActualForPeriod = useMemo(() => {
    if (!form.category || !form.period) return 0;
    return (actuals as any[]).filter((a: any) => a.category === form.category && a.period === form.period && (!editing || a.id !== editing.id))
      .reduce((sum: number, a: any) => sum + Number(a.actualAmount ?? 0), 0);
  }, [actuals, form.category, form.period, editing]);

  const wouldExceedBudget = plannedBudget > 0 && (totalActualForPeriod + Number(form.actualAmount || 0)) > plannedBudget;

  const createMutation = trpc.budget.createActual.useMutation({
    onSuccess: () => { utils.budget.listActuals.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Usage recorded"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.budget.updateActual.useMutation({
    onSuccess: () => { utils.budget.listActuals.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Updated"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.budget.deleteActual.useMutation({
    onSuccess: () => { utils.budget.listActuals.invalidate(); utils.dashboard.kpis.invalidate(); toast.success("Deleted"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });

  const openCreate = () => { setEditing(null); setForm({ ...emptyActual, retailerId: "", retailerName: "", retailerCode: "" }); setOpen(true); };
  const openEdit = (a: BudgetActual) => {
    setEditing(a);
    const d = a.usageDate instanceof Date ? a.usageDate.toISOString().split("T")[0] : String(a.usageDate).split("T")[0];
    setForm({ budgetSetupId: String(a.budgetSetupId ?? ""), category: a.category, period: a.period, actualAmount: String(a.actualAmount), description: a.description ?? "", usageDate: d, retailerId: String((a as any).retailerId ?? ""), retailerName: (a as any).retailerName ?? "", retailerCode: (a as any).retailerCode ?? "" });
    setOpen(true);
  };

  const handleRetailerChange = (retailerId: string) => {
    const r = (retailers as any[]).find((x: any) => x.id === Number(retailerId));
    setForm(f => ({ ...f, retailerId, retailerName: r?.name ?? "", retailerCode: r?.code ?? "" }));
  };

  const handleSave = () => {
    if (!form.category || !form.period || !form.actualAmount || !form.usageDate) { toast.error("Category, period, amount, and date are required."); return; }
    if (wouldExceedBudget && !window.confirm(`Warning: This will exceed the planned budget ($${plannedBudget.toLocaleString("en", { minimumFractionDigits: 2 })}). Continue?`)) return;
    const payload = { ...form, budgetSetupId: form.budgetSetupId ? Number(form.budgetSetupId) : undefined, retailerId: form.retailerId ? Number(form.retailerId) : undefined, retailerCode: form.retailerCode || undefined, description: form.description || undefined };
    if (editing) updateMutation.mutate({ id: editing.id, ...payload });
    else createMutation.mutate(payload);
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="flex justify-end">
          <Button size="sm" onClick={openCreate}><Plus className="h-4 w-4 mr-2" /> Record Usage</Button>
        </div>
      )}
      <Card className="border-0 shadow-sm">
        <CardContent className="p-0">
          {isLoading ? <div className="flex items-center justify-center h-32"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead className="text-right">Actual Amount</TableHead>
                  <TableHead>Usage Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Actor</TableHead>
                  {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {actuals.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No actual usage recorded yet</TableCell></TableRow>
                ) : actuals.map(a => (
                  <TableRow key={a.id}>
                    <TableCell className="font-medium">{a.category}</TableCell>
                    <TableCell>{a.period}</TableCell>
                    <TableCell className="text-right font-mono">${Number(a.actualAmount).toLocaleString("en", { minimumFractionDigits: 2 })}</TableCell>
                    <TableCell className="text-sm">{String(a.usageDate).split("T")[0]}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">{a.description ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{a.actor ?? "—"}</TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(a)}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteId(a.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editing ? "Edit Usage" : "Record Actual Usage"}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Category *</Label>
                  {isAdmin && onManageCategories && (
                    <button type="button" onClick={onManageCategories} className="text-xs text-primary hover:underline">Manage</button>
                  )}
                </div>
                <Select value={form.category} onValueChange={v => setForm(f => ({ ...f, category: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c: BudgetCategory) => (
                      <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>Period *</Label><Input value={form.period} onChange={e => setForm(f => ({ ...f, period: e.target.value }))} placeholder="e.g. 2024-Q1" /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Amount (USD) *</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                  <Input type="number" step="0.01" value={form.actualAmount} onChange={e => setForm(f => ({ ...f, actualAmount: e.target.value }))} className="pl-7" placeholder="0.00" />
                </div>
                {plannedBudget > 0 && (
                  <p className="text-xs text-muted-foreground">Budget: ${plannedBudget.toLocaleString("en", { minimumFractionDigits: 2 })} | Used: ${totalActualForPeriod.toLocaleString("en", { minimumFractionDigits: 2 })}</p>
                )}
              </div>
              <div className="space-y-2"><Label>Usage Date *</Label><Input type="date" value={form.usageDate} onChange={e => setForm(f => ({ ...f, usageDate: e.target.value }))} /></div>
            </div>
            {wouldExceedBudget && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                <AlertTriangle className="h-4 w-4 text-red-500 shrink-0" />
                <p className="text-xs text-red-700 font-medium">Over budget! Planned: ${plannedBudget.toLocaleString("en", { minimumFractionDigits: 2 })} — this entry will exceed the limit by ${(totalActualForPeriod + Number(form.actualAmount || 0) - plannedBudget).toLocaleString("en", { minimumFractionDigits: 2 })}.</p>
              </div>
            )}
            <div className="space-y-2">
              <Label className="flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /> Retailer (optional)</Label>
              <Select value={form.retailerId || "_none"} onValueChange={v => handleRetailerChange(v === "_none" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Select retailer" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">— None —</SelectItem>
                  {(retailers as any[]).map((r: any) => (
                    <SelectItem key={r.id} value={String(r.id)}>{r.name}{r.code ? ` (${r.code})` : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label>Description</Label><Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isPending}>{isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}{editing ? "Save" : "Record"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Delete Usage Record?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">This cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteId && deleteMutation.mutate({ id: deleteId })} disabled={deleteMutation.isPending}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Budget vs Actual Tab ─────────────────────────────────────────────────────
function BudgetVsActualTab() {
  const { data: setups = [] } = trpc.budget.listSetups.useQuery();
  const { data: actuals = [] } = trpc.budget.listActuals.useQuery();

  const categoryMap = new Map<string, { category: string; budget: number; actual: number }>();
  setups.forEach(s => {
    const existing = categoryMap.get(s.category) ?? { category: s.category, budget: 0, actual: 0 };
    existing.budget += Number(s.allocatedAmount);
    categoryMap.set(s.category, existing);
  });
  actuals.forEach(a => {
    const existing = categoryMap.get(a.category) ?? { category: a.category, budget: 0, actual: 0 };
    existing.actual += Number(a.actualAmount);
    categoryMap.set(a.category, existing);
  });
  const chartData = Array.from(categoryMap.values()).map(r => ({
    ...r,
    remaining: Math.max(0, r.budget - r.actual),
    pct: r.budget > 0 ? Math.round((r.actual / r.budget) * 100) : 0,
  }));

  const totalBudget = chartData.reduce((s, r) => s + r.budget, 0);
  const totalActual = chartData.reduce((s, r) => s + r.actual, 0);
  const totalRemaining = totalBudget - totalActual;
  const pct = totalBudget > 0 ? Math.round((totalActual / totalBudget) * 100) : 0;
  const overBudgetItems = chartData.filter(r => r.pct >= 100);
  const nearLimitItems = chartData.filter(r => r.pct >= 80 && r.pct < 100);

  return (
    <div className="space-y-6">
      {(overBudgetItems.length > 0 || nearLimitItems.length > 0) && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-1">
          {overBudgetItems.length > 0 && (
            <div className="flex items-center gap-2 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              <span><strong>Over Budget:</strong> {overBudgetItems.map(r => `${r.category} (${r.pct}%)`).join(", ")}</span>
            </div>
          )}
          {nearLimitItems.length > 0 && (
            <div className="flex items-center gap-2 text-sm text-amber-700">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              <span><strong>Near Limit (≥80%):</strong> {nearLimitItems.map(r => `${r.category} (${r.pct}%)`).join(", ")}</span>
            </div>
          )}
        </div>
      )}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Budget", value: `$${totalBudget.toLocaleString("en", { minimumFractionDigits: 2 })}`, color: "text-blue-600" },
          { label: "Total Used", value: `$${totalActual.toLocaleString("en", { minimumFractionDigits: 2 })}`, color: "text-amber-600" },
          { label: "Remaining", value: `$${totalRemaining.toLocaleString("en", { minimumFractionDigits: 2 })}`, color: totalRemaining >= 0 ? "text-emerald-600" : "text-red-600" },
        ].map(k => (
          <Card key={k.label} className="border-0 shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground mb-1">{k.label}</p>
              <p className={`text-xl font-bold ${k.color}`}>{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="space-y-2">
        <div className="flex justify-between text-sm items-center">
          <span className="text-muted-foreground">Overall Budget Used</span>
          <div className="flex items-center gap-2">
            <span className="font-medium">{pct}%</span>
            {pct >= 100 && <Badge className="bg-red-100 text-red-700 border-red-200 text-xs">Over Budget</Badge>}
            {pct >= 80 && pct < 100 && <Badge className="bg-amber-100 text-amber-700 border-amber-200 text-xs">Near Limit</Badge>}
          </div>
        </div>
        <Progress value={Math.min(pct, 100)} className={`h-2 ${pct >= 100 ? "[&>div]:bg-red-500" : pct >= 80 ? "[&>div]:bg-amber-500" : ""}`} />
      </div>
      {chartData.length > 0 && (
        <Card className="border-0 shadow-sm">
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Budget vs Actual by Category</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={chartData} margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => `$${v.toLocaleString("en", { minimumFractionDigits: 2 })}`} />
                <Legend />
                <Bar dataKey="budget" name="Budget" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" name="Actual" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ─── Reports Tab ─────────────────────────────────────────────────────────────
function ReportsTab() {
  const { isAdmin } = useAuthContext();
  const { data: setups = [] } = trpc.budget.listSetups.useQuery();
  const { data: actuals = [] } = trpc.budget.listActuals.useQuery();
  const { data: allCategories = [] } = trpc.budgetCategories.list.useQuery({ activeOnly: false });

  // Report export modal state
  const [exportOpen, setExportOpen] = useState(false);
  const [exportPeriod, setExportPeriod] = useState("Monthly");
  const [exportFormat, setExportFormat] = useState("Excel");
  const [exportCategory, setExportCategory] = useState("All");
  const [exportDateFrom, setExportDateFrom] = useState("");
  const [exportDateTo, setExportDateTo] = useState("");
  const [exportStatus, setExportStatus] = useState("All"); // All | Over Budget | On Track | Unused
  const [exportRemarks, setExportRemarks] = useState("");
  const logExportMutation = trpc.budget.logExport.useMutation();

  // Build report data
  const categoryMap = new Map<string, { category: string; budget: number; actual: number }>();
  setups.forEach(s => {
    const existing = categoryMap.get(s.category) ?? { category: s.category, budget: 0, actual: 0 };
    existing.budget += Number(s.allocatedAmount);
    categoryMap.set(s.category, existing);
  });
  actuals.forEach(a => {
    const existing = categoryMap.get(a.category) ?? { category: a.category, budget: 0, actual: 0 };
    existing.actual += Number(a.actualAmount);
    categoryMap.set(a.category, existing);
  });
  const reportRows = Array.from(categoryMap.values()).map(r => ({
    ...r,
    remaining: r.budget - r.actual,
    pct: r.budget > 0 ? Math.round((r.actual / r.budget) * 100) : 0,
  }));

  // Filter for export preview
  const filteredRows = reportRows.filter(r => {
    if (exportCategory !== "All" && r.category !== exportCategory) return false;
    if (exportStatus === "Over Budget" && r.pct <= 100) return false;
    if (exportStatus === "On Track" && (r.pct > 100 || r.budget === 0)) return false;
    if (exportStatus === "Unused" && r.actual > 0) return false;
    return true;
  });
  const filteredActuals = actuals.filter(a => {
    if (exportCategory !== "All" && a.category !== exportCategory) return false;
    const d = String(a.usageDate).split("T")[0];
    if (exportDateFrom && d < exportDateFrom) return false;
    if (exportDateTo && d > exportDateTo) return false;
    return true;
  });
  const _ptBudget = filteredRows.reduce((s, r) => s + r.budget, 0);
  const _ptActual = filteredRows.reduce((s, r) => s + r.actual, 0);
  const previewTotal = { budget: _ptBudget, actual: _ptActual, remaining: _ptBudget - _ptActual };

  const handleExport = () => {
    const now = new Date();
    const generatedDate = now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    const title = `LOCSTOC Budget Report — ${exportPeriod}`;
    // Log export to audit trail
    logExportMutation.mutate({ period: exportPeriod, format: exportFormat, category: exportCategory, remarks: exportRemarks || undefined });

    if (exportFormat === "Excel") {
      const wb = XLSX.utils.book_new();

      // Summary sheet
      const summaryData = [
        [title],
        [`Period: ${exportPeriod}`],
        [`Generated: ${generatedDate}`],
        [`Category Filter: ${exportCategory}`],
        exportDateFrom ? [`Date Range: ${exportDateFrom} to ${exportDateTo || "today"}`] : [],
        [],
        ["Summary"],
        ["Total Planned Budget", previewTotal.budget],
        ["Total Actual Used", previewTotal.actual],
        ["Total Remaining", previewTotal.remaining],
        [],
        ["Category Breakdown"],
        ["Category", "Planned Budget", "Actual Used", "Remaining", "% Used"],
        ...filteredRows.map(r => [r.category, r.budget, r.actual, r.remaining, `${r.pct}%`]),
      ].filter(r => r.length > 0);
      const ws1 = XLSX.utils.aoa_to_sheet(summaryData);
      XLSX.utils.book_append_sheet(wb, ws1, "Summary");

      // Detail sheet
      const detailData = [
        ["Budget Records Detail"],
        ["Category", "Period", "Actual Amount", "Usage Date", "Description", "Actor"],
        ...filteredActuals.map(a => [
          a.category, a.period, Number(a.actualAmount),
          String(a.usageDate).split("T")[0], a.description ?? "", a.actor ?? "",
        ]),
      ];
      const ws2 = XLSX.utils.aoa_to_sheet(detailData);
      XLSX.utils.book_append_sheet(wb, ws2, "Detail");

      XLSX.writeFile(wb, `LOCSTOC_Budget_Report_${exportPeriod}_${now.toISOString().split("T")[0]}.xlsx`);
      toast.success("Excel report exported");
    } else if (exportFormat === "PDF") {
      // PDF export via print
      const remarksSection = exportRemarks ? `<div style="margin-top:16px;padding:12px;background:#f9fafb;border-radius:6px;"><strong>Remarks:</strong><p style="margin:4px 0 0;color:#555;">${exportRemarks}</p></div>` : "";
      const html = `
        <html><head><title>${title}</title><style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #1a1a2e; }
          h1 { color: #18B7B5; font-size: 20px; margin-bottom: 4px; }
          .meta { color: #666; font-size: 12px; margin-bottom: 20px; }
          .summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; }
          .kpi { border: 1px solid #e5e7eb; border-radius: 8px; padding: 12px; }
          .kpi-label { font-size: 11px; color: #888; }
          .kpi-value { font-size: 18px; font-weight: bold; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 20px; }
          th { background: #081C43; color: white; padding: 8px 10px; text-align: left; }
          td { padding: 7px 10px; border-bottom: 1px solid #f0f0f0; }
          tr:nth-child(even) td { background: #f9fafb; }
          .footer { margin-top: 32px; font-size: 10px; color: #aaa; text-align: center; }
        </style></head><body>
        <h1>${title}</h1>
        <div class="meta">Period: ${exportPeriod} &nbsp;|&nbsp; Generated: ${generatedDate} &nbsp;|&nbsp; Category: ${exportCategory}${exportDateFrom ? ` &nbsp;|&nbsp; Date Range: ${exportDateFrom} – ${exportDateTo || "today"}` : ""}</div>
        <div class="summary">
          <div class="kpi"><div class="kpi-label">Total Planned Budget</div><div class="kpi-value" style="color:#3b82f6">$${previewTotal.budget.toLocaleString("en", { minimumFractionDigits: 2 })}</div></div>
          <div class="kpi"><div class="kpi-label">Total Actual Used</div><div class="kpi-value" style="color:#f59e0b">$${previewTotal.actual.toLocaleString("en", { minimumFractionDigits: 2 })}</div></div>
          <div class="kpi"><div class="kpi-label">Total Remaining</div><div class="kpi-value" style="color:${previewTotal.remaining >= 0 ? "#10b981" : "#ef4444"}">$${previewTotal.remaining.toLocaleString("en", { minimumFractionDigits: 2 })}</div></div>
        </div>
        <h3>Category Breakdown</h3>
        <table><thead><tr><th>Category</th><th>Planned Budget</th><th>Actual Used</th><th>Remaining</th><th>% Used</th></tr></thead>
        <tbody>${filteredRows.map(r => `<tr><td>${r.category}</td><td>$${r.budget.toLocaleString("en", { minimumFractionDigits: 2 })}</td><td>$${r.actual.toLocaleString("en", { minimumFractionDigits: 2 })}</td><td>$${r.remaining.toLocaleString("en", { minimumFractionDigits: 2 })}</td><td>${r.pct}%</td></tr>`).join("")}</tbody></table>
        <h3>Budget Records Detail</h3>
        <table><thead><tr><th>Category</th><th>Period</th><th>Actual Amount</th><th>Usage Date</th><th>Description</th><th>Actor</th></tr></thead>
        <tbody>${filteredActuals.map(a => `<tr><td>${a.category}</td><td>${a.period}</td><td>$${Number(a.actualAmount).toLocaleString("en", { minimumFractionDigits: 2 })}</td><td>${String(a.usageDate).split("T")[0]}</td><td>${a.description ?? "—"}</td><td>${a.actor ?? "—"}</td></tr>`).join("")}</tbody></table>
        ${remarksSection}
        <div class="footer">LOCSTOC Inventory Management System &nbsp;|&nbsp; Confidential</div>
        </body></html>
      `;
      const win = window.open("", "_blank");
      if (win) { win.document.write(html); win.document.close(); win.print(); }
      toast.success("PDF report opened for printing");
    }
    setExportOpen(false);
  };

  return (
    <div className="space-y-4">
      {isAdmin && (
        <div className="flex justify-end">
          <Button size="sm" onClick={() => setExportOpen(true)}>
            <FileBarChart className="h-4 w-4 mr-2" /> Export Report
          </Button>
        </div>
      )}

      {reportRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
          <FileText className="h-8 w-8 mb-2 opacity-40" />
          <p className="text-sm">No budget data yet. Add budget setups and actual usage to generate reports.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {reportRows.map(r => (
            <Card key={r.category} className="border-0 shadow-sm">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold text-sm">{r.category}</h3>
                  <Badge variant={r.pct > 100 ? "destructive" : r.pct > 80 ? "secondary" : "outline"}>
                    {r.pct}% used
                  </Badge>
                </div>
                <Progress value={Math.min(r.pct, 100)} className="h-2 mb-3" />
                <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                  <div><span className="block font-medium text-foreground">${r.budget.toLocaleString("en", { minimumFractionDigits: 2 })}</span>Planned</div>
                  <div><span className="block font-medium text-amber-600">${r.actual.toLocaleString("en", { minimumFractionDigits: 2 })}</span>Actual</div>
                  <div><span className={`block font-medium ${r.remaining >= 0 ? "text-emerald-600" : "text-red-600"}`}>${r.remaining.toLocaleString("en", { minimumFractionDigits: 2 })}</span>Remaining</div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Export Report Modal */}
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><FileBarChart className="h-5 w-5" /> Export Budget Report</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Report Period</Label>
                <Select value={exportPeriod} onValueChange={setExportPeriod}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Weekly", "Monthly", "Quarterly", "Yearly"].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Format</Label>
                <Select value={exportFormat} onValueChange={setExportFormat}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Excel">Excel (.xlsx)</SelectItem>
                    <SelectItem value="PDF">PDF (.pdf)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Category Filter</Label>
              <Select value={exportCategory} onValueChange={setExportCategory}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Categories</SelectItem>
                  {allCategories.map((c: BudgetCategory) => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Date From</Label><Input type="date" value={exportDateFrom} onChange={e => setExportDateFrom(e.target.value)} /></div>
              <div className="space-y-2"><Label>Date To</Label><Input type="date" value={exportDateTo} onChange={e => setExportDateTo(e.target.value)} /></div>
            </div>
            <div className="space-y-2">
              <Label>Status Filter</Label>
              <Select value={exportStatus} onValueChange={setExportStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Statuses</SelectItem>
                  <SelectItem value="Over Budget">Over Budget (&gt;100%)</SelectItem>
                  <SelectItem value="On Track">On Track (≤100%)</SelectItem>
                  <SelectItem value="Unused">Unused (0% actual)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Remarks (optional)</Label>
              <Textarea value={exportRemarks} onChange={e => setExportRemarks(e.target.value)} rows={2} placeholder="Add any notes or remarks for this report..." />
            </div>

            {/* Preview Summary */}
            <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Preview Summary</p>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-muted-foreground text-xs">Planned Budget</p>
                  <p className="font-semibold text-blue-600">${previewTotal.budget.toLocaleString("en", { minimumFractionDigits: 2 })}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Actual Used</p>
                  <p className="font-semibold text-amber-600">${previewTotal.actual.toLocaleString("en", { minimumFractionDigits: 2 })}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Remaining</p>
                  <p className={`font-semibold ${previewTotal.remaining >= 0 ? "text-emerald-600" : "text-red-600"}`}>${previewTotal.remaining.toLocaleString("en", { minimumFractionDigits: 2 })}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{filteredRows.length} categories · {filteredActuals.length} records</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExportOpen(false)}>Cancel</Button>
            <Button onClick={handleExport}>
              <Download className="h-4 w-4 mr-2" />
              Export {exportFormat}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function BudgetPlanning() {
  const { isAdmin } = useAuthContext();
  const [activeTab, setActiveTab] = useState("overview");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <DollarSign className="h-6 w-6" /> Budget Planning
        </h1>
        <p className="text-muted-foreground text-sm mt-1">Manage budgets, track actuals, and analyze spending</p>
      </div>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="overview">Budget vs Actual</TabsTrigger>
          <TabsTrigger value="setup">Budget Setup</TabsTrigger>
          <TabsTrigger value="actuals">Actual Usage</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
          <TabsTrigger value="categories">
            <Tag className="h-3.5 w-3.5 mr-1.5" />
            Categories
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-4"><BudgetVsActualTab /></TabsContent>
        <TabsContent value="setup" className="mt-4"><BudgetSetupTab onManageCategories={() => setActiveTab("categories")} /></TabsContent>
        <TabsContent value="actuals" className="mt-4"><ActualUsageTab onManageCategories={() => setActiveTab("categories")} /></TabsContent>
        <TabsContent value="reports" className="mt-4"><ReportsTab /></TabsContent>
        <TabsContent value="categories" className="mt-4"><BudgetCategoriesTab /></TabsContent>
      </Tabs>
    </div>
  );
}
