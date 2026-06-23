import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { CalendarClock, Plus, Search, Filter, Pencil, Trash2, CheckCircle, XCircle, Clock, RefreshCw } from "lucide-react";

type ScheduleRequest = {
  id: number;
  requestCode?: string;
  retailerName?: string;
  rackType?: string;
  serviceType?: string;
  serviceTypeOther?: string;
  preferredDate?: string;
  preferredTime?: string;
  remark?: string;
  requestedBy?: string;
  requestedByUserId?: number;
  status: string;
  reviewedBy?: string;
  reviewNote?: string;
  linkedScheduleId?: number;
  createdAt?: string;
  updatedAt?: string;
};

const EMPTY_FORM = {
  retailerName: "", rackType: "", serviceType: "", serviceTypeOther: "",
  preferredDate: "", preferredTime: "", remark: "",
};

const STATUS_COLORS: Record<string, string> = {
  Pending: "bg-amber-100 text-amber-700 border-amber-200",
  Approved: "bg-emerald-100 text-emerald-700 border-emerald-200",
  Rejected: "bg-red-100 text-red-700 border-red-200",
  Scheduled: "bg-blue-100 text-blue-700 border-blue-200",
  Completed: "bg-purple-100 text-purple-700 border-purple-200",
};

const STATUS_ICONS: Record<string, React.ReactNode> = {
  Pending: <Clock className="h-3 w-3" />,
  Approved: <CheckCircle className="h-3 w-3" />,
  Rejected: <XCircle className="h-3 w-3" />,
  Scheduled: <CalendarClock className="h-3 w-3" />,
  Completed: <CheckCircle className="h-3 w-3" />,
};

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge className={`text-xs font-medium border gap-1 ${STATUS_COLORS[status] ?? "bg-gray-100 text-gray-600 border-gray-200"}`}>
      {STATUS_ICONS[status]} {status}
    </Badge>
  );
}

export default function ScheduleRequests() {
  const { user, isAdmin } = useAuthContext();
  const utils = trpc.useUtils();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ScheduleRequest | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [reviewForm, setReviewForm] = useState({ status: "Approved", reviewNote: "" });

  const { data: requests = [], isLoading, refetch } = trpc.scheduleRequests.list.useQuery(
    { status: statusFilter === "all" ? undefined : statusFilter, search: search || undefined },
    { refetchOnWindowFocus: false }
  );

  const createMutation = trpc.scheduleRequests.create.useMutation({
    onSuccess: () => { utils.scheduleRequests.list.invalidate(); toast.success("Schedule request submitted"); setOpen(false); setForm({ ...EMPTY_FORM }); },
    onError: (e) => toast.error(e.message),
  });

  const updateStatusMutation = trpc.scheduleRequests.updateStatus.useMutation({
    onSuccess: () => { utils.scheduleRequests.list.invalidate(); toast.success("Request status updated"); setReviewOpen(false); setReviewTarget(null); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMutation = trpc.scheduleRequests.delete.useMutation({
    onSuccess: () => { utils.scheduleRequests.list.invalidate(); toast.success("Request deleted"); setDeleteId(null); },
    onError: (e) => toast.error(e.message),
  });

  const filtered = (requests as ScheduleRequest[]).filter(r => {
    const q = search.toLowerCase();
    return !q || (r.retailerName ?? "").toLowerCase().includes(q) || (r.requestedBy ?? "").toLowerCase().includes(q) || (r.requestCode ?? "").toLowerCase().includes(q);
  });

  const counts = {
    total: (requests as ScheduleRequest[]).length,
    pending: (requests as ScheduleRequest[]).filter(r => r.status === "Pending").length,
    approved: (requests as ScheduleRequest[]).filter(r => r.status === "Approved").length,
    rejected: (requests as ScheduleRequest[]).filter(r => r.status === "Rejected").length,
  };

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <CalendarClock className="h-6 w-6 text-primary" /> Schedule Requests
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">Submit and manage service schedule requests</p>
        </div>
        <Button size="sm" className="gap-1.5" onClick={() => { setForm({ ...EMPTY_FORM }); setOpen(true); }}>
          <Plus className="h-4 w-4" /> New Request
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total", value: counts.total, color: "text-foreground", bg: "bg-muted/40" },
          { label: "Pending", value: counts.pending, color: "text-amber-600", bg: "bg-amber-50" },
          { label: "Approved", value: counts.approved, color: "text-emerald-600", bg: "bg-emerald-50" },
          { label: "Rejected", value: counts.rejected, color: "text-red-600", bg: "bg-red-50" },
        ].map(c => (
          <div key={c.label} className={`rounded-xl border p-4 ${c.bg}`}>
            <p className={`text-2xl font-bold ${c.color}`}>{c.value}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{c.label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3 items-center flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search by retailer, requester, code..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9 h-9" />
        </div>
        <div className="flex items-center gap-1.5">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="Pending">Pending</SelectItem>
              <SelectItem value="Approved">Approved</SelectItem>
              <SelectItem value="Rejected">Rejected</SelectItem>
              <SelectItem value="Scheduled">Scheduled</SelectItem>
              <SelectItem value="Completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => refetch()}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      {/* Table */}
      <div className="rounded-lg border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-muted/50 border-b text-xs text-muted-foreground">
                <th className="px-4 py-2.5 text-left font-semibold">#</th>
                <th className="px-4 py-2.5 text-left font-semibold">Code</th>
                <th className="px-4 py-2.5 text-left font-semibold">Retailer</th>
                <th className="px-4 py-2.5 text-left font-semibold">Service Type</th>
                <th className="px-4 py-2.5 text-left font-semibold">Rack Type</th>
                <th className="px-4 py-2.5 text-left font-semibold">Preferred Date</th>
                <th className="px-4 py-2.5 text-left font-semibold">Requested By</th>
                <th className="px-4 py-2.5 text-left font-semibold">Status</th>
                <th className="px-4 py-2.5 text-left font-semibold">Review Note</th>
                <th className="px-4 py-2.5 text-center font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b">
                    {Array.from({ length: 10 }).map((_, j) => (
                      <td key={j} className="px-4 py-2.5"><Skeleton className="h-4 w-full" /></td>
                    ))}
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-12 text-muted-foreground">
                    <CalendarClock className="h-10 w-10 mx-auto mb-3 opacity-30" />
                    <p>No schedule requests found</p>
                    <p className="text-xs mt-1">Click "New Request" to submit one</p>
                  </td>
                </tr>
              ) : (
                filtered.map((req, i) => (
                  <tr key={req.id} className="border-b hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-2.5 text-muted-foreground text-xs">{i + 1}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{req.requestCode ?? "—"}</td>
                    <td className="px-4 py-2.5 font-medium">{req.retailerName ?? "—"}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {req.serviceType === "Other" ? req.serviceTypeOther : req.serviceType ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-xs">{req.rackType ?? "—"}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {req.preferredDate ? new Date(req.preferredDate).toLocaleDateString() : "—"}
                      {req.preferredTime && <span className="text-muted-foreground ml-1">{req.preferredTime}</span>}
                    </td>
                    <td className="px-4 py-2.5 text-xs">{req.requestedBy ?? "—"}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={req.status} /></td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground max-w-[160px] truncate" title={req.reviewNote ?? ""}>
                      {req.reviewNote ?? "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex gap-1 justify-center">
                        {isAdmin && req.status === "Pending" && (
                          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-emerald-600 hover:text-emerald-700"
                            onClick={() => { setReviewTarget(req); setReviewForm({ status: "Approved", reviewNote: "" }); setReviewOpen(true); }}>
                            <CheckCircle className="h-3.5 w-3.5" /> Review
                          </Button>
                        )}
                        {isAdmin && (
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive"
                            onClick={() => setDeleteId(req.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Dialog */}
      <Dialog open={open} onOpenChange={v => !v && setOpen(false)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>New Schedule Request</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 space-y-1.5">
                <Label className="text-xs">Retailer Name</Label>
                <Input value={form.retailerName} onChange={e => setForm(f => ({ ...f, retailerName: e.target.value }))} placeholder="e.g. Aeon Mall" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Rack Type</Label>
                <Select value={form.rackType} onValueChange={v => setForm(f => ({ ...f, rackType: v }))}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="Select rack type" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Rack 60cm">Rack 60cm</SelectItem>
                    <SelectItem value="Rack 120cm">Rack 120cm</SelectItem>
                    <SelectItem value="Rack 180cm">Rack 180cm</SelectItem>
                    <SelectItem value="Canopy">Canopy</SelectItem>
                    <SelectItem value="Light Box">Light Box</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Service Type</Label>
                <Select value={form.serviceType} onValueChange={v => setForm(f => ({ ...f, serviceType: v }))}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="Select service" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Installation">Installation</SelectItem>
                    <SelectItem value="Maintenance">Maintenance</SelectItem>
                    <SelectItem value="Disassembly">Disassembly</SelectItem>
                    <SelectItem value="Relocation">Relocation</SelectItem>
                    <SelectItem value="Inspection">Inspection</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.serviceType === "Other" && (
                <div className="col-span-2 space-y-1.5">
                  <Label className="text-xs">Specify Service Type</Label>
                  <Input value={form.serviceTypeOther} onChange={e => setForm(f => ({ ...f, serviceTypeOther: e.target.value }))} placeholder="Describe the service..." />
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs">Preferred Date</Label>
                <Input type="date" value={form.preferredDate} onChange={e => setForm(f => ({ ...f, preferredDate: e.target.value }))} className="h-9" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Preferred Time</Label>
                <Input type="time" value={form.preferredTime} onChange={e => setForm(f => ({ ...f, preferredTime: e.target.value }))} className="h-9" />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label className="text-xs">Remark</Label>
                <Textarea value={form.remark} onChange={e => setForm(f => ({ ...f, remark: e.target.value }))} placeholder="Additional notes or instructions..." rows={3} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => createMutation.mutate(form)} disabled={createMutation.isPending}>
              {createMutation.isPending ? "Submitting..." : "Submit Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Dialog */}
      <Dialog open={reviewOpen} onOpenChange={v => !v && setReviewOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Review Request — {reviewTarget?.requestCode}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-muted/40 p-3 text-sm space-y-1.5">
              <div className="flex justify-between"><span className="text-muted-foreground">Retailer:</span><span className="font-medium">{reviewTarget?.retailerName}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Service:</span><span>{reviewTarget?.serviceType}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Preferred Date:</span><span>{reviewTarget?.preferredDate ? new Date(reviewTarget.preferredDate).toLocaleDateString() : "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Requested By:</span><span>{reviewTarget?.requestedBy}</span></div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Decision</Label>
              <Select value={reviewForm.status} onValueChange={v => setReviewForm(f => ({ ...f, status: v }))}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Approved">Approve</SelectItem>
                  <SelectItem value="Rejected">Reject</SelectItem>
                  <SelectItem value="Scheduled">Mark as Scheduled</SelectItem>
                  <SelectItem value="Completed">Mark as Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Review Note</Label>
              <Textarea value={reviewForm.reviewNote} onChange={e => setReviewForm(f => ({ ...f, reviewNote: e.target.value }))} placeholder="Optional note for the requester..." rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewOpen(false)}>Cancel</Button>
            <Button onClick={() => reviewTarget && updateStatusMutation.mutate({ id: reviewTarget.id, status: reviewForm.status, reviewNote: reviewForm.reviewNote || undefined })}
              disabled={updateStatusMutation.isPending}
              className={reviewForm.status === "Rejected" ? "bg-red-500 hover:bg-red-600 text-white" : ""}>
              {updateStatusMutation.isPending ? "Saving..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={deleteId !== null} onOpenChange={v => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Request?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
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
