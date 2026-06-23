import { useState, useMemo, useRef } from "react";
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
import { Plus, Search, Download, Edit, Trash2, Building2, Filter, X, Phone, Mail, MapPin, Upload, FileSpreadsheet } from "lucide-react";
import * as XLSX from "xlsx";

type Retailer = {
  id: number;
  name: string;
  code?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  location?: string;
  category?: string;
  status?: string;
  shelfInstallDate?: string;
  rackFrom?: string;
  rack60?: number;
  rack120?: number;
  rack180?: number;
  rackWidth?: string;
  rackHeight?: string;
  lightBoxStatus?: string;
  lightBoxRemark?: string;
  lightBox60?: number;
  lightBox120?: number;
  canopy60?: number;
  canopy120?: number;
  canopy180?: number;
  canopyWidth?: string;
  canopyHeight?: string;
  canopyStatus?: string;
  notes?: string;
  createdAt?: string;
};

const EMPTY_FORM = {
  name: "", code: "",
  contactPerson: "", phone: "", email: "", location: "", category: "",
  status: "active",
  shelfInstallDate: "", rackFrom: "",
  rack60: 0, rack120: 0, rack180: 0,
  rackWidth: "", rackHeight: "",
  lightBoxStatus: "No", lightBoxRemark: "",
  lightBox60: 0, lightBox120: 0,
  canopy60: 0, canopy120: 0, canopy180: 0,
  canopyWidth: "", canopyHeight: "",
  canopyStatus: "None",
  notes: "",
};

function StatusBadge({ status }: { status?: string }) {
  if (!status) return <Badge variant="outline">—</Badge>;
  const map: Record<string, string> = {
    active: "bg-emerald-100 text-emerald-700 border-emerald-200",
    inactive: "bg-red-100 text-red-700 border-red-200",
  };
  return <Badge className={`text-xs font-medium border ${map[status] ?? "bg-gray-100 text-gray-600"}`}>{status}</Badge>;
}

function LightBoxBadge({ val }: { val?: string }) {
  if (!val) return <span className="text-muted-foreground text-xs">—</span>;
  const yes = val === "Yes";
  return <Badge className={`text-xs font-medium border ${yes ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-red-100 text-red-700 border-red-200"}`}>{val}</Badge>;
}

function CanopyBadge({ val }: { val?: string }) {
  if (!val || val === "None") return <span className="text-muted-foreground text-xs">None</span>;
  const map: Record<string, string> = {
    Installed: "bg-emerald-100 text-emerald-700 border-emerald-200",
    Pending: "bg-amber-100 text-amber-700 border-amber-200",
  };
  return <Badge className={`text-xs font-medium border ${map[val] ?? "bg-gray-100 text-gray-600"}`}>{val}</Badge>;
}

export default function Retailers() {
  const { isAdmin } = useAuthContext();
  const utils = trpc.useUtils();
  const { data: retailers = [], isLoading } = trpc.retailers.list.useQuery({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createMutation = trpc.retailers.create.useMutation({
    onSuccess: () => { utils.retailers.list.invalidate(); toast.success("Retailer added"); setOpen(false); resetForm(); },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.retailers.update.useMutation({
    onSuccess: () => { utils.retailers.list.invalidate(); toast.success("Retailer updated"); setOpen(false); resetForm(); },
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.retailers.delete.useMutation({
    onSuccess: () => { utils.retailers.list.invalidate(); toast.success("Retailer deleted"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Retailer | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [showFilters, setShowFilters] = useState(false);
  const [bulkUploading, setBulkUploading] = useState(false);

  function resetForm() { setForm({ ...EMPTY_FORM }); setEditing(null); }
  function openAdd() { resetForm(); setOpen(true); }
  function openEdit(r: Retailer) {
    setEditing(r);
    setForm({
      name: r.name ?? "",
      code: r.code ?? "",
      contactPerson: r.contactPerson ?? "",
      phone: r.phone ?? "",
      email: r.email ?? "",
      location: r.location ?? "",
      category: r.category ?? "",
      status: r.status ?? "active",
      shelfInstallDate: r.shelfInstallDate ? r.shelfInstallDate.split("T")[0] : "",
      rackFrom: r.rackFrom ?? "",
      rack60: r.rack60 ?? 0,
      rack120: r.rack120 ?? 0,
      rack180: r.rack180 ?? 0,
      rackWidth: r.rackWidth ?? "",
      rackHeight: r.rackHeight ?? "",
      lightBoxStatus: r.lightBoxStatus ?? "No",
      lightBoxRemark: r.lightBoxRemark ?? "",
      lightBox60: r.lightBox60 ?? 0,
      lightBox120: r.lightBox120 ?? 0,
      canopy60: r.canopy60 ?? 0,
      canopy120: r.canopy120 ?? 0,
      canopy180: r.canopy180 ?? 0,
      canopyWidth: r.canopyWidth ?? "",
      canopyHeight: r.canopyHeight ?? "",
      canopyStatus: r.canopyStatus ?? "None",
      notes: r.notes ?? "",
    });
    setOpen(true);
  }

  function f(key: string, val: string | number) {
    setForm(prev => ({ ...prev, [key]: val }));
  }

  function handleSave() {
    if (!form.name.trim()) { toast.error("Retailer name is required"); return; }
    const payload = {
      ...form,
      rack60: Number(form.rack60) || 0,
      rack120: Number(form.rack120) || 0,
      rack180: Number(form.rack180) || 0,
      lightBox60: Number(form.lightBox60) || 0,
      lightBox120: Number(form.lightBox120) || 0,
      canopy60: Number(form.canopy60) || 0,
      canopy120: Number(form.canopy120) || 0,
      canopy180: Number(form.canopy180) || 0,
    };
    if (editing) updateMutation.mutate({ id: editing.id, ...payload });
    else createMutation.mutate(payload);
  }

  const filtered = useMemo(() => {
    let list = retailers as Retailer[];
    if (search) {
      const s = search.toLowerCase();
      list = list.filter(r =>
        r.name.toLowerCase().includes(s) ||
        (r.code ?? "").toLowerCase().includes(s) ||
        (r.contactPerson ?? "").toLowerCase().includes(s) ||
        (r.location ?? "").toLowerCase().includes(s)
      );
    }
    if (filterStatus !== "all") list = list.filter(r => r.status === filterStatus);
    return list;
  }, [retailers, search, filterStatus]);

  function handleExport() {
    const rows = filtered.map((r, i) => ({
      "#": i + 1, Name: r.name, Code: r.code ?? "",
      "Contact Person": r.contactPerson ?? "", Phone: r.phone ?? "", Email: r.email ?? "",
      Location: r.location ?? "", Category: r.category ?? "", Status: r.status ?? "",
      "Shelf Install Date": r.shelfInstallDate ? new Date(r.shelfInstallDate).toLocaleDateString() : "",
      "Rack From": r.rackFrom ?? "",
      "Rack 60cm": r.rack60 ?? 0, "Rack 120cm": r.rack120 ?? 0, "Rack 180cm": r.rack180 ?? 0,
      "Rack Width": r.rackWidth ?? "", "Rack Height": r.rackHeight ?? "",
      "Light Box": r.lightBoxStatus ?? "", "Light Box Remark": r.lightBoxRemark ?? "",
      "Light Box 60cm": r.lightBox60 ?? 0, "Light Box 120cm": r.lightBox120 ?? 0,
      "Canopy 60cm": r.canopy60 ?? 0, "Canopy 120cm": r.canopy120 ?? 0, "Canopy 180cm": r.canopy180 ?? 0,
      "Canopy Width": r.canopyWidth ?? "", "Canopy Height": r.canopyHeight ?? "",
      "Canopy Status": r.canopyStatus ?? "", Notes: r.notes ?? "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Retailers");
    XLSX.writeFile(wb, `retailers_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("Exported to Excel");
  }

  function handleDownloadTemplate() {
    const headers = [
      "Name*", "Code", "Contact Person", "Phone", "Email", "Location", "Category",
      "Status (active/inactive)", "Shelf Install Date (YYYY-MM-DD)", "Rack From",
      "Rack 60cm", "Rack 120cm", "Rack 180cm", "Rack Width", "Rack Height",
      "Light Box (Yes/No)", "Light Box Remark", "Light Box 60cm", "Light Box 120cm",
      "Canopy 60cm", "Canopy 120cm", "Canopy 180cm", "Canopy Width", "Canopy Height",
      "Canopy Status (None/Installed/Pending)", "Notes"
    ];
    const example = [
      "ABC Supermarket", "RET-001", "John Doe", "+60 12-345 6789", "john@abc.com",
      "Kuala Lumpur", "Supermarket", "active", "2024-01-15", "Warehouse A",
      2, 1, 0, "90cm", "180cm", "Yes", "Double-sided", 1, 0,
      1, 0, 0, "120cm", "60cm", "Installed", "Near entrance"
    ];
    const ws = XLSX.utils.aoa_to_sheet([headers, example]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, "retailers_upload_template.xlsx");
    toast.success("Template downloaded");
  }

  async function handleBulkUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkUploading(true);
    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws) as Record<string, unknown>[];
      if (rows.length === 0) { toast.error("No data rows found in file"); return; }
      let created = 0, failed = 0;
      for (const row of rows) {
        const name = String(row["Name*"] ?? row["Name"] ?? "").trim();
        if (!name) { failed++; continue; }
        try {
          await createMutation.mutateAsync({
            name,
            code: String(row["Code"] ?? "").trim() || undefined,
            contactPerson: String(row["Contact Person"] ?? "").trim() || undefined,
            phone: String(row["Phone"] ?? "").trim() || undefined,
            email: String(row["Email"] ?? "").trim() || undefined,
            location: String(row["Location"] ?? "").trim() || undefined,
            category: String(row["Category"] ?? "").trim() || undefined,
            status: String(row["Status (active/inactive)"] ?? "active").trim() || "active",
            shelfInstallDate: String(row["Shelf Install Date (YYYY-MM-DD)"] ?? "").trim() || undefined,
            rackFrom: String(row["Rack From"] ?? "").trim() || undefined,
            rack60: Number(row["Rack 60cm"] ?? 0),
            rack120: Number(row["Rack 120cm"] ?? 0),
            rack180: Number(row["Rack 180cm"] ?? 0),
            rackWidth: String(row["Rack Width"] ?? "").trim() || undefined,
            rackHeight: String(row["Rack Height"] ?? "").trim() || undefined,
            lightBoxStatus: String(row["Light Box (Yes/No)"] ?? "No").trim() || "No",
            lightBoxRemark: String(row["Light Box Remark"] ?? "").trim() || undefined,
            lightBox60: Number(row["Light Box 60cm"] ?? 0),
            lightBox120: Number(row["Light Box 120cm"] ?? 0),
            canopy60: Number(row["Canopy 60cm"] ?? 0),
            canopy120: Number(row["Canopy 120cm"] ?? 0),
            canopy180: Number(row["Canopy 180cm"] ?? 0),
            canopyWidth: String(row["Canopy Width"] ?? "").trim() || undefined,
            canopyHeight: String(row["Canopy Height"] ?? "").trim() || undefined,
            canopyStatus: String(row["Canopy Status (None/Installed/Pending)"] ?? "None").trim() || "None",
            notes: String(row["Notes"] ?? "").trim() || undefined,
          });
          created++;
        } catch {
          failed++;
        }
      }
      utils.retailers.list.invalidate();
      toast.success(`Bulk upload complete: ${created} added, ${failed} failed`);
    } catch (err) {
      toast.error("Failed to parse file. Please use the template.");
    } finally {
      setBulkUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" /> Retailer Management
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">{filtered.length} of {retailers.length} retailers</p>
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
          {isAdmin && (
            <Button onClick={handleDownloadTemplate} variant="outline" size="sm" className="gap-1.5">
              <FileSpreadsheet className="h-4 w-4" /> Template
            </Button>
          )}
          {isAdmin && (
            <>
              <Button
                variant="outline" size="sm" className="gap-1.5"
                disabled={bulkUploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" /> {bulkUploading ? "Uploading..." : "Bulk Upload"}
              </Button>
              <input ref={fileInputRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={handleBulkUpload} />
            </>
          )}
          {isAdmin && <Button onClick={handleExport} variant="outline" size="sm" className="gap-1.5"><Download className="h-4 w-4" /> Export</Button>}
          {isAdmin && <Button onClick={openAdd} size="sm" className="gap-1.5 bg-primary hover:bg-primary/90"><Plus className="h-4 w-4" /> Add Retailer</Button>}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search name, code, contact, location..." className="pl-9" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {/* Quick-filter pills */}
        <div className="flex gap-1.5 flex-wrap">
          {(["all", "active", "inactive"] as const).map(s => {
            const count = s === "all" ? (retailers as any[]).length : (retailers as any[]).filter((r: any) => r.status === s).length;
            return (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  filterStatus === s
                    ? s === "active" ? "bg-emerald-600 text-white border-emerald-600"
                      : s === "inactive" ? "bg-red-500 text-white border-red-500"
                      : "bg-[#081C43] text-white border-[#081C43]"
                    : "bg-background text-muted-foreground border-border hover:border-primary/50"
                }`}
              >
                {s === "all" ? `All (${count})` : s === "active" ? `Active (${count})` : `Inactive (${count})`}
              </button>
            );
          })}
        </div>
        {search && (
          <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setFilterStatus("all"); }}>
            <X className="h-4 w-4 mr-1" /> Clear
          </Button>
        )}
      </div>

      <div className="rounded-lg border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[2000px]">
            <thead>
              <tr className="bg-muted/50 border-b text-xs text-muted-foreground">
                <th rowSpan={2} className="sticky left-0 z-20 bg-muted/50 px-3 py-2 text-left font-semibold w-8">#</th>
                <th rowSpan={2} className="sticky left-8 z-20 bg-muted/50 px-3 py-2 text-left font-semibold min-w-[150px] border-r">Retailer</th>
                <th rowSpan={2} className="px-3 py-2 text-left font-semibold">Status</th>
                <th rowSpan={2} className="px-3 py-2 text-left font-semibold">Code</th>
                <th rowSpan={2} className="px-3 py-2 text-left font-semibold">Contact</th>
                <th rowSpan={2} className="px-3 py-2 text-left font-semibold">Location</th>
                <th rowSpan={2} className="px-3 py-2 text-left font-semibold">Category</th>
                <th rowSpan={2} className="px-3 py-2 text-left font-semibold whitespace-nowrap">Shelf Install</th>
                <th rowSpan={2} className="px-3 py-2 text-left font-semibold">Rack From</th>
                <th colSpan={5} className="px-3 py-1.5 text-center font-semibold border-l bg-blue-50 text-blue-700">Rack Type</th>
                <th colSpan={4} className="px-3 py-1.5 text-center font-semibold border-l bg-amber-50 text-amber-700">Light Box</th>
                <th colSpan={6} className="px-3 py-1.5 text-center font-semibold border-l bg-purple-50 text-purple-700">Canopy</th>
                {isAdmin && <th rowSpan={2} className="px-3 py-2 text-center font-semibold border-l">Actions</th>}
              </tr>
              <tr className="bg-muted/30 border-b text-xs text-muted-foreground">
                <th className="px-3 py-1.5 border-l bg-blue-50/50">60cm</th>
                <th className="px-3 py-1.5 bg-blue-50/50">120cm</th>
                <th className="px-3 py-1.5 bg-blue-50/50">180cm</th>
                <th className="px-3 py-1.5 bg-blue-50/50">W</th>
                <th className="px-3 py-1.5 bg-blue-50/50">H</th>
                <th className="px-3 py-1.5 border-l bg-amber-50/50">Status</th>
                <th className="px-3 py-1.5 bg-amber-50/50">Remark</th>
                <th className="px-3 py-1.5 bg-amber-50/50">60cm</th>
                <th className="px-3 py-1.5 bg-amber-50/50">120cm</th>
                <th className="px-3 py-1.5 border-l bg-purple-50/50">60cm</th>
                <th className="px-3 py-1.5 bg-purple-50/50">120cm</th>
                <th className="px-3 py-1.5 bg-purple-50/50">180cm</th>
                <th className="px-3 py-1.5 bg-purple-50/50">W</th>
                <th className="px-3 py-1.5 bg-purple-50/50">H</th>
                <th className="px-3 py-1.5 bg-purple-50/50">Status</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b">
                    {Array.from({ length: 25 }).map((_, j) => <td key={j} className="px-3 py-2"><Skeleton className="h-4 w-full" /></td>)}
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={26} className="text-center py-16 text-muted-foreground">
                    <Building2 className="h-10 w-10 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No retailers found</p>
                    <p className="text-xs mt-1">Add your first retailer or use Bulk Upload to import from Excel</p>
                  </td>
                </tr>
              ) : (
                filtered.map((r, i) => (
                  <tr key={r.id} className="border-b hover:bg-muted/30 transition-colors">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2.5 border-r text-muted-foreground text-xs">{i + 1}</td>
                    <td className="sticky left-8 z-10 bg-white px-3 py-2.5 border-r">
                      <div className="font-medium">{r.name}</div>
                      {r.notes && <div className="text-xs text-muted-foreground truncate max-w-[140px]">{r.notes}</div>}
                    </td>
                    <td className="px-3 py-2.5"><StatusBadge status={r.status} /></td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground font-mono">{r.code || "—"}</td>
                    <td className="px-3 py-2.5 text-xs">
                      {r.contactPerson && <div className="font-medium">{r.contactPerson}</div>}
                      {r.phone && <div className="text-muted-foreground flex items-center gap-1"><Phone className="h-3 w-3" />{r.phone}</div>}
                      {r.email && <div className="text-muted-foreground flex items-center gap-1"><Mail className="h-3 w-3" />{r.email}</div>}
                      {!r.contactPerson && !r.phone && !r.email && "—"}
                    </td>
                    <td className="px-3 py-2.5 text-xs max-w-[120px]">
                      {r.location ? <div className="flex items-start gap-1"><MapPin className="h-3 w-3 mt-0.5 shrink-0 text-muted-foreground" /><span className="truncate">{r.location}</span></div> : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-xs">{r.category || "—"}</td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap">{r.shelfInstallDate ? new Date(r.shelfInstallDate).toLocaleDateString() : "—"}</td>
                    <td className="px-3 py-2.5 text-xs">{r.rackFrom || "—"}</td>
                    <td className="px-3 py-2.5 text-xs border-l text-center">{r.rack60 ?? 0}</td>
                    <td className="px-3 py-2.5 text-xs text-center">{r.rack120 ?? 0}</td>
                    <td className="px-3 py-2.5 text-xs text-center">{r.rack180 ?? 0}</td>
                    <td className="px-3 py-2.5 text-xs text-center text-muted-foreground">{r.rackWidth || "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-center text-muted-foreground">{r.rackHeight || "—"}</td>
                    <td className="px-3 py-2.5 border-l"><LightBoxBadge val={r.lightBoxStatus} /></td>
                    <td className="px-3 py-2.5 text-xs max-w-[100px] truncate">{r.lightBoxRemark || "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-center">{r.lightBox60 ?? 0}</td>
                    <td className="px-3 py-2.5 text-xs text-center">{r.lightBox120 ?? 0}</td>
                    <td className="px-3 py-2.5 text-xs border-l text-center">{r.canopy60 ?? 0}</td>
                    <td className="px-3 py-2.5 text-xs text-center">{r.canopy120 ?? 0}</td>
                    <td className="px-3 py-2.5 text-xs text-center">{r.canopy180 ?? 0}</td>
                    <td className="px-3 py-2.5 text-xs text-center text-muted-foreground">{r.canopyWidth || "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-center text-muted-foreground">{r.canopyHeight || "—"}</td>
                    <td className="px-3 py-2.5"><CanopyBadge val={r.canopyStatus} /></td>
                    {isAdmin && (
                      <td className="px-3 py-2.5 border-l">
                        <div className="flex gap-1 justify-center">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(r)}><Edit className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteId(r.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={open} onOpenChange={(v) => { if (!v) { setOpen(false); resetForm(); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? "Edit Retailer" : "Add Retailer"}</DialogTitle></DialogHeader>
          <div className="space-y-5 py-2">
            <div>
              <p className="text-xs font-semibold text-primary uppercase tracking-wide mb-3">Basic Information</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5 col-span-2">
                  <Label>Retailer Name <span className="text-destructive">*</span></Label>
                  <Input value={form.name} onChange={e => f("name", e.target.value)} placeholder="e.g. ABC Supermarket" />
                </div>
                <div className="space-y-1.5">
                  <Label>Retailer Code</Label>
                  <Input value={form.code} onChange={e => f("code", e.target.value)} placeholder="e.g. RET-001" />
                </div>
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Input value={form.category} onChange={e => f("category", e.target.value)} placeholder="e.g. Supermarket, Pharmacy" />
                </div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={v => f("status", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Shelf Installation Date</Label>
                  <Input type="date" value={form.shelfInstallDate} onChange={e => f("shelfInstallDate", e.target.value)} />
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-green-600 uppercase tracking-wide mb-3">Contact Information</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Contact Person</Label>
                  <Input value={form.contactPerson} onChange={e => f("contactPerson", e.target.value)} placeholder="Name" />
                </div>
                <div className="space-y-1.5">
                  <Label>Phone</Label>
                  <Input value={form.phone} onChange={e => f("phone", e.target.value)} placeholder="+60 12-345 6789" />
                </div>
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input type="email" value={form.email} onChange={e => f("email", e.target.value)} placeholder="contact@retailer.com" />
                </div>
                <div className="space-y-1.5">
                  <Label>Location / Address</Label>
                  <Input value={form.location} onChange={e => f("location", e.target.value)} placeholder="e.g. Kuala Lumpur" />
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide mb-3">Rack Information</p>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1.5 col-span-3">
                  <Label>Rack From</Label>
                  <Input value={form.rackFrom} onChange={e => f("rackFrom", e.target.value)} placeholder="e.g. Warehouse A" />
                </div>
                <div className="space-y-1.5">
                  <Label>60cm Qty</Label>
                  <Input type="number" min={0} value={form.rack60} onChange={e => f("rack60", Number(e.target.value))} />
                </div>
                <div className="space-y-1.5">
                  <Label>120cm Qty</Label>
                  <Input type="number" min={0} value={form.rack120} onChange={e => f("rack120", Number(e.target.value))} />
                </div>
                <div className="space-y-1.5">
                  <Label>180cm Qty</Label>
                  <Input type="number" min={0} value={form.rack180} onChange={e => f("rack180", Number(e.target.value))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Rack Width</Label>
                  <Input value={form.rackWidth} onChange={e => f("rackWidth", e.target.value)} placeholder="e.g. 90cm" />
                </div>
                <div className="space-y-1.5">
                  <Label>Rack Height</Label>
                  <Input value={form.rackHeight} onChange={e => f("rackHeight", e.target.value)} placeholder="e.g. 180cm" />
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-amber-600 uppercase tracking-wide mb-3">Light Box</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Light Box Status</Label>
                  <Select value={form.lightBoxStatus} onValueChange={v => f("lightBoxStatus", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Yes">Yes</SelectItem>
                      <SelectItem value="No">No</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Light Box Remark</Label>
                  <Input value={form.lightBoxRemark} onChange={e => f("lightBoxRemark", e.target.value)} placeholder="Optional remark" />
                </div>
                <div className="space-y-1.5">
                  <Label>Light Box 60cm Qty</Label>
                  <Input type="number" min={0} value={form.lightBox60} onChange={e => f("lightBox60", Number(e.target.value))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Light Box 120cm Qty</Label>
                  <Input type="number" min={0} value={form.lightBox120} onChange={e => f("lightBox120", Number(e.target.value))} />
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-purple-600 uppercase tracking-wide mb-3">Canopy</p>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label>60cm Qty</Label>
                  <Input type="number" min={0} value={form.canopy60} onChange={e => f("canopy60", Number(e.target.value))} />
                </div>
                <div className="space-y-1.5">
                  <Label>120cm Qty</Label>
                  <Input type="number" min={0} value={form.canopy120} onChange={e => f("canopy120", Number(e.target.value))} />
                </div>
                <div className="space-y-1.5">
                  <Label>180cm Qty</Label>
                  <Input type="number" min={0} value={form.canopy180} onChange={e => f("canopy180", Number(e.target.value))} />
                </div>
                <div className="space-y-1.5">
                  <Label>Canopy Width</Label>
                  <Input value={form.canopyWidth} onChange={e => f("canopyWidth", e.target.value)} placeholder="e.g. 120cm" />
                </div>
                <div className="space-y-1.5">
                  <Label>Canopy Height</Label>
                  <Input value={form.canopyHeight} onChange={e => f("canopyHeight", e.target.value)} placeholder="e.g. 60cm" />
                </div>
                <div className="space-y-1.5">
                  <Label>Canopy Status</Label>
                  <Select value={form.canopyStatus} onValueChange={v => f("canopyStatus", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="None">None</SelectItem>
                      <SelectItem value="Installed">Installed</SelectItem>
                      <SelectItem value="Pending">Pending</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Notes</p>
              <Textarea value={form.notes} onChange={e => f("notes", e.target.value)} placeholder="Additional notes about this retailer..." rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setOpen(false); resetForm(); }}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending} className="bg-primary hover:bg-primary/90">
              {editing ? "Update" : "Add Retailer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={v => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Retailer?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone. The retailer record will be permanently removed.</AlertDialogDescription>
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
