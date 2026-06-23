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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Plus, Search, Download, Edit, Trash2, Calendar, List, Clock, CheckCircle2, AlertCircle, XCircle, Filter, ChevronLeft, ChevronRight } from "lucide-react";
import * as XLSX from "xlsx";

type Schedule = {
  id: number; retailerId?: number; retailerName?: string; retailerCode?: string;
  contactPerson?: string; contactNumber?: string; location?: string; mapLink?: string;
  taskType?: string; scheduleDate?: string; startTime?: string; endTime?: string;
  assignedStaff?: string; priority?: string; status?: string;
  rackType?: string; rackSize?: string; quantity?: number;
  lightBoxRequired?: boolean; canopyRequired?: boolean;
  remarks?: string; completionRemarks?: string;
  createdAt?: string;
};

type Retailer = { id: number; name: string; code?: string; contactPerson?: string; contactNumber?: string; location?: string; };

const EMPTY_FORM = {
  retailerId: "", retailerName: "", retailerCode: "", contactPerson: "", contactNumber: "",
  location: "", mapLink: "", taskType: "Installation", scheduleDate: "", startTime: "", endTime: "",
  assignedStaff: "", priority: "Medium", status: "Scheduled",
  rackType: "", rackSize: "", quantity: "",
  lightBoxRequired: "false", canopyRequired: "false",
  remarks: "", completionRemarks: "",
};

const STATUS_COLORS: Record<string, string> = {
  Scheduled: "bg-blue-100 text-blue-700 border-blue-200",
  "In Progress": "bg-amber-100 text-amber-700 border-amber-200",
  Completed: "bg-emerald-100 text-emerald-700 border-emerald-200",
  Cancelled: "bg-red-100 text-red-700 border-red-200",
  Postponed: "bg-purple-100 text-purple-700 border-purple-200",
  Overdue: "bg-orange-100 text-orange-700 border-orange-200",
};

const PRIORITY_COLORS: Record<string, string> = {
  High: "bg-red-100 text-red-700",
  Medium: "bg-amber-100 text-amber-700",
  Low: "bg-green-100 text-green-700",
};

function StatusBadge({ status }: { status?: string }) {
  if (!status) return null;
  return <Badge className={`text-xs font-medium border ${STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600"}`}>{status}</Badge>;
}

function PriorityBadge({ priority }: { priority?: string }) {
  if (!priority) return null;
  return <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${PRIORITY_COLORS[priority] ?? "bg-gray-100 text-gray-600"}`}>{priority}</span>;
}

function CalendarView({ schedules, onEdit }: { schedules: Schedule[]; onEdit: (s: Schedule) => void }) {
  const [currentDate, setCurrentDate] = useState(new Date());
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  const schedulesByDate = useMemo(() => {
    const map: Record<string, Schedule[]> = {};
    schedules.forEach(s => {
      if (s.scheduleDate) {
        const key = s.scheduleDate.split("T")[0];
        if (!map[key]) map[key] = [];
        map[key].push(s);
      }
    });
    return map;
  }, [schedules]);

  const monthName = currentDate.toLocaleString("default", { month: "long", year: "numeric" });
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">{monthName}</h3>
        <div className="flex gap-2">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentDate(new Date(year, month - 1, 1))}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" className="h-8" onClick={() => setCurrentDate(new Date())}>Today</Button>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentDate(new Date(year, month + 1, 1))}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px bg-border rounded-xl overflow-hidden border">
        {days.map(d => (
          <div key={d} className="bg-muted/50 text-center text-xs font-semibold py-2 text-muted-foreground">{d}</div>
        ))}
        {Array.from({ length: firstDay }).map((_, i) => <div key={`empty-${i}`} className="bg-background min-h-[80px]" />)}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const daySchedules = schedulesByDate[dateStr] ?? [];
          const isToday = today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
          return (
            <div key={day} className={`bg-background min-h-[80px] p-1.5 ${isToday ? "ring-2 ring-primary ring-inset" : ""}`}>
              <span className={`text-xs font-medium inline-flex items-center justify-center w-5 h-5 rounded-full ${isToday ? "bg-primary text-white" : "text-foreground"}`}>{day}</span>
              <div className="mt-1 space-y-0.5">
                {daySchedules.slice(0, 3).map(s => (
                  <button key={s.id} onClick={() => onEdit(s)} className={`w-full text-left text-xs px-1.5 py-0.5 rounded truncate border ${STATUS_COLORS[s.status ?? ""] ?? "bg-gray-100 text-gray-600"}`}>
                    {s.retailerName ?? s.taskType}
                  </button>
                ))}
                {daySchedules.length > 3 && <span className="text-xs text-muted-foreground pl-1">+{daySchedules.length - 3} more</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function RetailerScheduling() {
  const { isAdmin } = useAuthContext();
  const utils = trpc.useUtils();
  const { data: schedules = [], isLoading } = trpc.schedules.list.useQuery({});
  const { data: retailers = [] } = trpc.retailers.list.useQuery({});
  const { data: summary } = trpc.schedules.summary.useQuery();

  const createMutation = trpc.schedules.create.useMutation({
    onSuccess: () => { utils.schedules.list.invalidate(); utils.schedules.summary.invalidate(); toast.success("Schedule added"); setOpen(false); resetForm(); },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.schedules.update.useMutation({
    onSuccess: () => { utils.schedules.list.invalidate(); utils.schedules.summary.invalidate(); toast.success("Schedule updated"); setOpen(false); resetForm(); },
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.schedules.delete.useMutation({
    onSuccess: () => { utils.schedules.list.invalidate(); utils.schedules.summary.invalidate(); toast.success("Schedule deleted"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterPriority, setFilterPriority] = useState("all");
  const [filterTaskType, setFilterTaskType] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [viewTab, setViewTab] = useState("table");

  function resetForm() { setForm({ ...EMPTY_FORM }); setEditing(null); }
  function openAdd() { resetForm(); setOpen(true); }
  function openEdit(s: Schedule) {
    setEditing(s);
    setForm({
      retailerId: s.retailerId ? String(s.retailerId) : "",
      retailerName: s.retailerName ?? "", retailerCode: s.retailerCode ?? "",
      contactPerson: s.contactPerson ?? "", contactNumber: s.contactNumber ?? "",
      location: s.location ?? "", mapLink: s.mapLink ?? "",
      taskType: s.taskType ?? "Installation",
      scheduleDate: s.scheduleDate ? s.scheduleDate.split("T")[0] : "",
      startTime: s.startTime ?? "", endTime: s.endTime ?? "",
      assignedStaff: s.assignedStaff ?? "", priority: s.priority ?? "Medium", status: s.status ?? "Scheduled",
      rackType: s.rackType ?? "", rackSize: s.rackSize ?? "", quantity: s.quantity ? String(s.quantity) : "",
      lightBoxRequired: s.lightBoxRequired ? "true" : "false",
      canopyRequired: s.canopyRequired ? "true" : "false",
      remarks: s.remarks ?? "", completionRemarks: s.completionRemarks ?? "",
    });
    setOpen(true);
  }

  function handleRetailerSelect(id: string) {
    const r = (retailers as Retailer[]).find(r => String(r.id) === id);
    if (r) {
      setForm(p => ({ ...p, retailerId: id, retailerName: r.name, retailerCode: r.code ?? "", contactPerson: (r as any).contactPerson ?? "", contactNumber: (r as any).contactNumber ?? "", location: (r as any).location ?? "" }));
    } else {
      setForm(p => ({ ...p, retailerId: id }));
    }
  }

  function handleSave() {
    if (!form.scheduleDate) { toast.error("Schedule date is required"); return; }
    const payload = {
      retailerId: form.retailerId ? Number(form.retailerId) : undefined,
      retailerName: form.retailerName || undefined,
      retailerCode: form.retailerCode || undefined,
      contactPerson: form.contactPerson || undefined,
      contactNumber: form.contactNumber || undefined,
      location: form.location || undefined,
      mapLink: form.mapLink || undefined,
      taskType: form.taskType || undefined,
      scheduleDate: form.scheduleDate,
      startTime: form.startTime || undefined,
      endTime: form.endTime || undefined,
      assignedStaff: form.assignedStaff || undefined,
      priority: form.priority || undefined,
      status: form.status || undefined,
      rackType: form.rackType || undefined,
      rackSize: form.rackSize || undefined,
      quantity: form.quantity ? Number(form.quantity) : undefined,
      lightBoxRequired: form.lightBoxRequired === "true",
      canopyRequired: form.canopyRequired === "true",
      remarks: form.remarks || undefined,
      completionRemarks: form.completionRemarks || undefined,
    };
    if (editing) updateMutation.mutate({ id: editing.id, ...payload });
    else createMutation.mutate(payload);
  }

  const filtered = useMemo(() => {
    let list = schedules as Schedule[];
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(s =>
        s.retailerName?.toLowerCase().includes(q) ||
        s.retailerCode?.toLowerCase().includes(q) ||
        s.taskType?.toLowerCase().includes(q) ||
        s.assignedStaff?.toLowerCase().includes(q) ||
        s.location?.toLowerCase().includes(q)
      );
    }
    if (filterStatus !== "all") list = list.filter(s => s.status === filterStatus);
    if (filterPriority !== "all") list = list.filter(s => s.priority === filterPriority);
    if (filterTaskType !== "all") list = list.filter(s => s.taskType === filterTaskType);
    if (dateFrom) list = list.filter(s => s.scheduleDate && s.scheduleDate >= dateFrom);
    if (dateTo) list = list.filter(s => s.scheduleDate && s.scheduleDate <= dateTo);
    return list;
  }, [schedules, search, filterStatus, filterPriority, filterTaskType, dateFrom, dateTo]);

  function exportExcel() {
    const rows = filtered.map((s, i) => ({
      No: i + 1, "Retailer": s.retailerName, "Code": s.retailerCode,
      "Task Type": s.taskType, "Date": s.scheduleDate,
      "Start": s.startTime, "End": s.endTime,
      "Staff": s.assignedStaff, "Priority": s.priority, "Status": s.status,
      "Location": s.location, "Rack Type": s.rackType, "Rack Size": s.rackSize,
      "Qty": s.quantity, "Light Box": s.lightBoxRequired ? "Yes" : "No",
      "Canopy": s.canopyRequired ? "Yes" : "No",
      "Remarks": s.remarks, "Completion Notes": s.completionRemarks,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Schedules");
    XLSX.writeFile(wb, `schedules_${new Date().toISOString().split("T")[0]}.xlsx`);
    toast.success("Exported to Excel");
  }

  const f = (field: keyof typeof form, val: string) => setForm(p => ({ ...p, [field]: val }));

  const summaryCards = [
    { label: "Today", value: (summary as any)?.today ?? 0, icon: Clock, color: "text-blue-600 bg-blue-50" },
    { label: "Upcoming", value: (summary as any)?.upcoming ?? 0, icon: Calendar, color: "text-amber-600 bg-amber-50" },
    { label: "Completed This Week", value: (summary as any)?.completedThisWeek ?? 0, icon: CheckCircle2, color: "text-emerald-600 bg-emerald-50" },
    { label: "Overdue", value: (summary as any)?.overdue ?? 0, icon: AlertCircle, color: "text-orange-600 bg-orange-50" },
    { label: "Cancelled", value: (summary as any)?.cancelled ?? 0, icon: XCircle, color: "text-red-600 bg-red-50" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Calendar className="h-6 w-6 text-primary" /> Retailer Scheduling
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Manage installation, maintenance, and service schedules</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <Button variant="outline" size="sm" onClick={exportExcel} className="gap-1.5">
              <Download className="h-4 w-4" /> Export
            </Button>
          )}
          {isAdmin && (
            <Button size="sm" onClick={openAdd} className="gap-1.5 bg-primary hover:bg-primary/90">
              <Plus className="h-4 w-4" /> Add Schedule
            </Button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {summaryCards.map(card => (
          <div key={card.label} className="bg-card border rounded-xl p-4 shadow-sm">
            <div className={`inline-flex p-2 rounded-lg mb-2 ${card.color}`}>
              <card.icon className="h-4 w-4" />
            </div>
            <p className="text-2xl font-bold">{card.value}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{card.label}</p>
          </div>
        ))}
      </div>

      {/* View Tabs */}
      <Tabs value={viewTab} onValueChange={setViewTab}>
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="table" className="gap-1.5"><List className="h-4 w-4" /> Table</TabsTrigger>
            <TabsTrigger value="calendar" className="gap-1.5"><Calendar className="h-4 w-4" /> Calendar</TabsTrigger>
          </TabsList>
          <div className="flex gap-2 items-center">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search schedules..." className="pl-9 h-8 w-56 text-sm" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
        </div>

        <TabsContent value="table" className="mt-4 space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap gap-3 items-center">
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-36 h-8 text-sm"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                {["Scheduled", "In Progress", "Completed", "Cancelled", "Postponed", "Overdue"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterPriority} onValueChange={setFilterPriority}>
              <SelectTrigger className="w-32 h-8 text-sm"><SelectValue placeholder="Priority" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Priorities</SelectItem>
                {["High", "Medium", "Low"].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterTaskType} onValueChange={setFilterTaskType}>
              <SelectTrigger className="w-36 h-8 text-sm"><SelectValue placeholder="Task Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Task Types</SelectItem>
                {["Installation", "Maintenance", "Removal", "Inspection", "Delivery", "Other"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input type="date" className="h-8 text-sm w-36" value={dateFrom} onChange={e => setDateFrom(e.target.value)} placeholder="From" />
            <Input type="date" className="h-8 text-sm w-36" value={dateTo} onChange={e => setDateTo(e.target.value)} placeholder="To" />
            <span className="text-sm text-muted-foreground ml-auto">{filtered.length} records</span>
          </div>

          {/* Table */}
          <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-muted/50 border-b">
                    <th className="px-3 py-2.5 text-left font-semibold w-10">No</th>
                    <th className="px-3 py-2.5 text-left font-semibold">Retailer</th>
                    <th className="px-3 py-2.5 text-left font-semibold">Task Type</th>
                    <th className="px-3 py-2.5 text-left font-semibold">Date</th>
                    <th className="px-3 py-2.5 text-left font-semibold">Time</th>
                    <th className="px-3 py-2.5 text-left font-semibold">Staff</th>
                    <th className="px-3 py-2.5 text-left font-semibold">Priority</th>
                    <th className="px-3 py-2.5 text-left font-semibold">Status</th>
                    <th className="px-3 py-2.5 text-left font-semibold">Location</th>
                    {isAdmin && <th className="px-3 py-2.5 text-center font-semibold">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i} className="border-b">
                        {Array.from({ length: 9 }).map((_, j) => <td key={j} className="px-3 py-2"><Skeleton className="h-4 w-full" /></td>)}
                      </tr>
                    ))
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="text-center py-16 text-muted-foreground">
                        <Calendar className="h-10 w-10 mx-auto mb-3 opacity-30" />
                        <p className="font-medium">No schedules found</p>
                        <p className="text-xs mt-1">Add your first schedule to get started</p>
                      </td>
                    </tr>
                  ) : (
                    filtered.map((s, i) => (
                      <tr key={s.id} className="border-b hover:bg-muted/30 transition-colors">
                        <td className="px-3 py-2.5 text-muted-foreground text-xs">{i + 1}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium">{s.retailerName ?? "—"}</p>
                          {s.retailerCode && <p className="text-xs text-muted-foreground font-mono">{s.retailerCode}</p>}
                        </td>
                        <td className="px-3 py-2.5 text-xs">{s.taskType ?? "—"}</td>
                        <td className="px-3 py-2.5 text-xs whitespace-nowrap">{s.scheduleDate ? new Date(s.scheduleDate).toLocaleDateString() : "—"}</td>
                        <td className="px-3 py-2.5 text-xs whitespace-nowrap">{s.startTime && s.endTime ? `${s.startTime} – ${s.endTime}` : s.startTime ?? "—"}</td>
                        <td className="px-3 py-2.5 text-xs">{s.assignedStaff ?? "—"}</td>
                        <td className="px-3 py-2.5"><PriorityBadge priority={s.priority} /></td>
                        <td className="px-3 py-2.5"><StatusBadge status={s.status} /></td>
                        <td className="px-3 py-2.5 text-xs max-w-[120px] truncate">{s.location ?? "—"}</td>
                        {isAdmin && (
                          <td className="px-3 py-2.5">
                            <div className="flex gap-1 justify-center">
                              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(s)}><Edit className="h-3.5 w-3.5" /></Button>
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteId(s.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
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
        </TabsContent>

        <TabsContent value="calendar" className="mt-4">
          <CalendarView schedules={schedules as Schedule[]} onEdit={openEdit} />
        </TabsContent>
      </Tabs>

      {/* Add/Edit Dialog */}
      <Dialog open={open} onOpenChange={(v) => { if (!v) { setOpen(false); resetForm(); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Schedule" : "Add Schedule"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-5 py-2">
            {/* Retailer Info */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Retailer Information</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 space-y-1.5">
                  <Label>Select Retailer</Label>
                  <Select value={form.retailerId} onValueChange={handleRetailerSelect}>
                    <SelectTrigger><SelectValue placeholder="Choose retailer (optional)" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None / General</SelectItem>
                      {(retailers as Retailer[]).map(r => <SelectItem key={r.id} value={String(r.id)}>{r.name} {r.code ? `(${r.code})` : ""}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>Retailer Name</Label><Input value={form.retailerName} onChange={e => f("retailerName", e.target.value)} placeholder="Auto-filled or manual" /></div>
                <div className="space-y-1.5"><Label>Retailer Code</Label><Input value={form.retailerCode} onChange={e => f("retailerCode", e.target.value)} placeholder="Auto-filled or manual" /></div>
                <div className="space-y-1.5"><Label>Contact Person</Label><Input value={form.contactPerson} onChange={e => f("contactPerson", e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Contact Number</Label><Input value={form.contactNumber} onChange={e => f("contactNumber", e.target.value)} /></div>
                <div className="col-span-2 space-y-1.5"><Label>Location</Label><Input value={form.location} onChange={e => f("location", e.target.value)} /></div>
                <div className="col-span-2 space-y-1.5"><Label>Map Link</Label><Input value={form.mapLink} onChange={e => f("mapLink", e.target.value)} placeholder="https://maps.google.com/..." /></div>
              </div>
            </div>
            {/* Schedule Details */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Schedule Details</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Task Type</Label>
                  <Select value={form.taskType} onValueChange={v => f("taskType", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["Installation", "Maintenance", "Removal", "Inspection", "Delivery", "Other"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5"><Label>Schedule Date *</Label><Input type="date" value={form.scheduleDate} onChange={e => f("scheduleDate", e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Start Time</Label><Input type="time" value={form.startTime} onChange={e => f("startTime", e.target.value)} /></div>
                <div className="space-y-1.5"><Label>End Time</Label><Input type="time" value={form.endTime} onChange={e => f("endTime", e.target.value)} /></div>
                <div className="space-y-1.5"><Label>Assigned Staff</Label><Input value={form.assignedStaff} onChange={e => f("assignedStaff", e.target.value)} /></div>
                <div className="space-y-1.5">
                  <Label>Priority</Label>
                  <Select value={form.priority} onValueChange={v => f("priority", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["High", "Medium", "Low"].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={v => f("status", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {["Scheduled", "In Progress", "Completed", "Cancelled", "Postponed", "Overdue"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            {/* Work Scope */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Work Scope</p>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5"><Label>Rack Type</Label><Input value={form.rackType} onChange={e => f("rackType", e.target.value)} placeholder="e.g. Standard, Custom" /></div>
                <div className="space-y-1.5"><Label>Rack Size</Label><Input value={form.rackSize} onChange={e => f("rackSize", e.target.value)} placeholder="e.g. 120cm" /></div>
                <div className="space-y-1.5"><Label>Quantity</Label><Input type="number" value={form.quantity} onChange={e => f("quantity", e.target.value)} /></div>
                <div className="space-y-1.5">
                  <Label>Light Box Required</Label>
                  <Select value={form.lightBoxRequired} onValueChange={v => f("lightBoxRequired", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="false">No</SelectItem><SelectItem value="true">Yes</SelectItem></SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Canopy Required</Label>
                  <Select value={form.canopyRequired} onValueChange={v => f("canopyRequired", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="false">No</SelectItem><SelectItem value="true">Yes</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            {/* Notes */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Notes</p>
              <div className="space-y-4">
                <div className="space-y-1.5"><Label>Remarks</Label><Textarea value={form.remarks} onChange={e => f("remarks", e.target.value)} rows={2} /></div>
                <div className="space-y-1.5"><Label>Completion Remarks</Label><Textarea value={form.completionRemarks} onChange={e => f("completionRemarks", e.target.value)} rows={2} placeholder="Fill after completion" /></div>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setOpen(false); resetForm(); }}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending} className="bg-primary hover:bg-primary/90">
              {editing ? "Update" : "Add Schedule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={deleteId !== null} onOpenChange={v => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Schedule?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone. The schedule record will be permanently removed.</AlertDialogDescription>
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
