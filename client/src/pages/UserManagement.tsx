import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Users, Plus, Pencil, Key, Search, ShieldCheck, Eye, Loader2, Shield, Check, Settings2, Trash2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

type User = {
  id: number;
  username: string;
  name?: string | null;
  role: string;
  status?: string | null;
  createdAt: Date;
};


const MODULES = [
  "Products", "IN Transactions", "OUT Transactions", "Stock Adjustments",
  "Retailers", "Retailer Scheduling", "Schedule Requests",
  "Manufacturing Orders", "Budget Planning", "Record Tracker", "Reports"
];
const PERMISSIONS = ["canView", "canCreate", "canEdit", "canDelete", "canExport", "canApprove"] as const;
const PERM_LABELS: Record<string, string> = {
  canView: "View", canCreate: "Create", canEdit: "Edit",
  canDelete: "Delete", canExport: "Export", canApprove: "Approve"
};
type Role = { id: number; name: string; description?: string; isActive?: number };
type RolePerm = { id: number; roleId: number; module: string; canView: number; canCreate: number; canEdit: number; canDelete: number; canExport: number; canApprove: number };

function PermissionMatrix({ roleId }: { roleId: number }) {
  const utils = trpc.useUtils();
  const { data: perms = [], isLoading } = trpc.roles.getPermissions.useQuery({ roleId });
  const upsertMutation = trpc.roles.upsertPermission.useMutation({
    onSuccess: () => { utils.roles.getPermissions.invalidate({ roleId }); toast.success("Permission saved"); },
    onError: (e) => toast.error(e.message),
  });
  const getPermVal = (module: string, perm: string): number => {
    const row = (perms as RolePerm[]).find(p => p.module === module);
    return row ? (row as any)[perm] ?? 0 : 0;
  };
  const togglePerm = (module: string, perm: string, currentVal: number) => {
    const row = (perms as RolePerm[]).find(p => p.module === module);
    const base = { roleId, module, canView: row?.canView ?? 0, canCreate: row?.canCreate ?? 0, canEdit: row?.canEdit ?? 0, canDelete: row?.canDelete ?? 0, canExport: row?.canExport ?? 0, canApprove: row?.canApprove ?? 0 };
    upsertMutation.mutate({ ...base, [perm]: currentVal ? 0 : 1 });
  };
  if (isLoading) return <div className="py-4 text-center text-muted-foreground text-sm">Loading...</div>;
  return (
    <div className="overflow-x-auto mt-3">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-muted/50 border-b text-xs text-muted-foreground">
            <th className="px-3 py-2 text-left font-semibold min-w-[140px]">Module</th>
            {PERMISSIONS.map(p => <th key={p} className="px-2 py-2 text-center font-semibold">{PERM_LABELS[p]}</th>)}
          </tr>
        </thead>
        <tbody>
          {MODULES.map(mod => (
            <tr key={mod} className="border-b hover:bg-muted/20">
              <td className="px-3 py-2 font-medium text-sm">{mod}</td>
              {PERMISSIONS.map(perm => {
                const val = getPermVal(mod, perm);
                return (
                  <td key={perm} className="px-2 py-2 text-center">
                    <button onClick={() => togglePerm(mod, perm, val)} disabled={upsertMutation.isPending}
                      className={`w-5 h-5 rounded border-2 flex items-center justify-center mx-auto transition-all ${val ? "bg-emerald-500 border-emerald-500 text-white" : "bg-white border-gray-200 hover:border-gray-400"}`}>
                      {val ? <Check className="h-3 w-3" /> : null}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RolesSection() {
  const utils = trpc.useUtils();
  const { data: roles = [], isLoading } = trpc.roles.list.useQuery();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [form, setForm] = useState({ name: "", description: "" });
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const createMutation = trpc.roles.create.useMutation({
    onSuccess: () => { utils.roles.list.invalidate(); toast.success("Role created"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const updateMutation = trpc.roles.update.useMutation({
    onSuccess: () => { utils.roles.list.invalidate(); toast.success("Role updated"); setOpen(false); },
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.roles.delete.useMutation({
    onSuccess: () => { utils.roles.list.invalidate(); toast.success("Role deleted"); setDeleteId(null); setSelectedRoleId(null); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2"><Shield className="h-4 w-4 text-violet-500" /> Roles & Permissions</CardTitle>
          <Button size="sm" className="gap-1.5 h-8 text-xs" onClick={() => { setEditing(null); setForm({ name: "", description: "" }); setOpen(true); }}>
            <Plus className="h-3.5 w-3.5" /> New Role
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? <div className="py-4 text-center text-muted-foreground text-sm">Loading roles...</div>
        : (roles as Role[]).length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Shield className="h-8 w-8 mx-auto mb-2 opacity-30" />
            <p className="text-sm">No custom roles yet. Create one to define granular permissions.</p>
          </div>
        ) : (roles as Role[]).map(role => (
          <div key={role.id} className={`rounded-lg border p-3 cursor-pointer transition-all ${selectedRoleId === role.id ? "border-primary bg-primary/5" : "hover:border-primary/40"}`}
            onClick={() => setSelectedRoleId(selectedRoleId === role.id ? null : role.id)}>
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">{role.name}</span>
                  {!role.isActive && <Badge variant="outline" className="text-xs text-muted-foreground">Inactive</Badge>}
                </div>
                {role.description && <p className="text-xs text-muted-foreground mt-0.5">{role.description}</p>}
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={e => { e.stopPropagation(); setEditing(role); setForm({ name: role.name, description: role.description ?? "" }); setOpen(true); }}>
                  <Pencil className="h-3 w-3" />
                </Button>
                <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive" onClick={e => { e.stopPropagation(); setDeleteId(role.id); }}>
                  <Trash2 className="h-3 w-3" />
                </Button>
                <Settings2 className="h-3.5 w-3.5 text-muted-foreground self-center ml-1" />
              </div>
            </div>
            {selectedRoleId === role.id && <PermissionMatrix roleId={role.id} />}
          </div>
        ))}
      </CardContent>
      <Dialog open={open} onOpenChange={v => !v && setOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editing ? "Edit Role" : "Create Role"}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Role Name *</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Sales Manager" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Description</Label>
              <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="What this role can do..." rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={() => {
              if (!form.name.trim()) { toast.error("Role name is required"); return; }
              if (editing) updateMutation.mutate({ id: editing.id, ...form });
              else createMutation.mutate(form);
            }} disabled={createMutation.isPending || updateMutation.isPending}>
              {editing ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={deleteId !== null} onOpenChange={v => !v && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Role?</AlertDialogTitle>
            <AlertDialogDescription>All permissions for this role will be removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate({ id: deleteId })} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

export default function UserManagement() {
  const { user: currentUser } = useAuthContext();
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [deactivateId, setDeactivateId] = useState<number | null>(null);

  // Form state
  const [formUsername, setFormUsername] = useState("");
  const [formName, setFormName] = useState("");
  const [formRole, setFormRole] = useState<"admin" | "viewer">("viewer");
  const [formCustomRoleId, setFormCustomRoleId] = useState<number | null>(null);
  const [formCustomRoleName, setFormCustomRoleName] = useState<string | null>(null);
  const [formPassword, setFormPassword] = useState("");
  const [formConfirm, setFormConfirm] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordTargetId, setPasswordTargetId] = useState<number | null>(null);

  const utils = trpc.useUtils();

  const { data: users = [], isLoading } = trpc.users.list.useQuery();
  // Load custom roles from DB for the Create User dropdown
  const { data: customRoles = [] } = trpc.roles.list.useQuery();

  const createUser = trpc.users.create.useMutation({
    onSuccess: () => {
      toast.success("User created successfully.");
      utils.users.list.invalidate();
      resetForm();
      setShowForm(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const updateUser = trpc.users.updateRole.useMutation({
    onSuccess: () => {
      toast.success("User updated successfully.");
      utils.users.list.invalidate();
      resetForm();
      setShowForm(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const changePassword = trpc.users.changePassword.useMutation({
    onSuccess: () => {
      toast.success("Password changed successfully.");
      setShowPasswordModal(false);
      setNewPassword("");
      setConfirmNewPassword("");
      setPasswordTargetId(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const updateStatus = trpc.users.updateStatus.useMutation({
    onSuccess: () => {
      toast.success("User status updated.");
      utils.users.list.invalidate();
      setDeactivateId(null);
    },
    onError: (e: { message: string }) => toast.error(e.message),
  });

  const resetForm = () => {
    setFormUsername(""); setFormName(""); setFormRole("viewer");
    setFormCustomRoleId(null); setFormCustomRoleName(null);
    setFormPassword(""); setFormConfirm(""); setEditUser(null);
  };

  const openCreate = () => {
    resetForm();
    setShowForm(true);
  };

  const openEdit = (u: User) => {
    setEditUser(u);
    setFormUsername(u.username);
    setFormName(u.name ?? "");
    setFormRole(u.role === "admin" ? "admin" : "viewer");
    // Restore custom role if present
    const uWithCustom = u as any;
    setFormCustomRoleId(uWithCustom.customRoleId ?? null);
    setFormCustomRoleName(uWithCustom.customRoleName ?? null);
    setFormPassword("");
    setFormConfirm("");
    setShowForm(true);
  };

  const openChangePassword = (u: User) => {
    setPasswordTargetId(u.id);
    setNewPassword("");
    setConfirmNewPassword("");
    setShowPasswordModal(true);
  };

  const handleSubmit = () => {
    if (!formUsername.trim()) { toast.error("Username is required."); return; }
    if (!editUser && !formPassword) { toast.error("Password is required for new users."); return; }
    if (formPassword && formPassword !== formConfirm) { toast.error("Passwords do not match."); return; }

    if (editUser) {
      updateUser.mutate({ id: editUser.id, role: formRole === "admin" ? "admin" : "viewer", customRoleId: formCustomRoleId ?? undefined, customRoleName: formCustomRoleName ?? undefined });
    } else {
      createUser.mutate({ username: formUsername, name: formName || undefined, role: formRole === "admin" ? "admin" : "viewer", password: formPassword, customRoleId: formCustomRoleId ?? undefined, customRoleName: formCustomRoleName ?? undefined });
    }
  };

  const handleChangePassword = () => {
    if (!newPassword) { toast.error("Password is required."); return; }
    if (newPassword !== confirmNewPassword) { toast.error("Passwords do not match."); return; }
    if (!passwordTargetId) return;
    changePassword.mutate({ id: passwordTargetId, newPassword });
  };

  const filtered = (users as User[]).filter(u =>
    u.username.toLowerCase().includes(search.toLowerCase()) ||
    (u.name ?? "").toLowerCase().includes(search.toLowerCase())
  );

  const isBusy = createUser.isPending || updateUser.isPending;
  const isUpdateBusy = updateUser.isPending;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6" /> User Management
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Manage system users, roles, and access</p>
        </div>
        <Button onClick={openCreate} className="bg-[#18B7B5] hover:bg-[#14a3a1] text-white gap-2">
          <Plus className="h-4 w-4" /> Add User
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Users", value: (users as User[]).length, icon: <Users className="h-5 w-5 text-[#18B7B5]" /> },
          { label: "Admins", value: (users as User[]).filter(u => u.role === "admin").length, icon: <ShieldCheck className="h-5 w-5 text-violet-500" /> },
          { label: "Viewers", value: (users as User[]).filter(u => u.role !== "admin").length, icon: <Eye className="h-5 w-5 text-slate-400" /> },
        ].map(c => (
          <Card key={c.label} className="border-0 shadow-sm">
            <CardContent className="p-5 flex items-center gap-4">
              {c.icon}
              <div>
                <p className="text-2xl font-bold">{c.value}</p>
                <p className="text-xs text-muted-foreground">{c.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Table */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search users..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-32">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-muted-foreground">
              <Users className="h-8 w-8 mb-2 opacity-30" />
              <p className="text-sm">No users found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Username</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map(u => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-[#18B7B5]/10 flex items-center justify-center text-[#18B7B5] text-xs font-bold uppercase">
                          {u.username.charAt(0)}
                        </div>
                        {u.username}
                        {u.id === currentUser?.id && (
                          <Badge className="text-[10px] px-1 py-0 bg-[#18B7B5]/10 text-[#18B7B5] border-[#18B7B5]/20">You</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{u.name ?? "—"}</TableCell>
                    <TableCell>
                      {u.role === "admin" ? (
                        <Badge className="bg-violet-100 text-violet-700 border-violet-200 gap-1">
                          <ShieldCheck className="h-3 w-3" /> Admin
                        </Badge>
                      ) : (u as any).customRoleName ? (
                        <Badge className="bg-blue-100 text-blue-700 border-blue-200 gap-1">
                          <Shield className="h-3 w-3" /> {(u as any).customRoleName}
                        </Badge>
                      ) : (
                        <Badge className="bg-slate-100 text-slate-600 border-slate-200 gap-1">
                          <Eye className="h-3 w-3" /> Viewer
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge className={u.status === "inactive" ? "bg-red-100 text-red-600 border-red-200" : "bg-emerald-100 text-emerald-700 border-emerald-200"}>
                        {u.status === "inactive" ? "Inactive" : "Active"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => openEdit(u)} className="h-7 w-7 p-0">
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => openChangePassword(u)} className="h-7 w-7 p-0">
                          <Key className="h-3.5 w-3.5" />
                        </Button>
                        {u.id !== currentUser?.id && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeactivateId(u.id)}
                            className={`h-7 text-xs px-2 ${u.status === "inactive" ? "text-emerald-600 hover:text-emerald-700" : "text-red-500 hover:text-red-600"}`}
                          >
                            {u.status === "inactive" ? "Activate" : "Deactivate"}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* ─── Roles & Permissions ─────────────────────────────────────────── */}
      <RolesSection />

      {/* Create / Edit Dialog */}
      <Dialog open={showForm} onOpenChange={v => { if (!v) resetForm(); setShowForm(v); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editUser ? "Edit User" : "Add New User"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Username *</Label>
              <Input
                placeholder="e.g. john.doe"
                value={formUsername}
                onChange={e => setFormUsername(e.target.value)}
                disabled={!!editUser}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Display Name</Label>
              <Input
                placeholder="Full name (optional)"
                value={formName}
                onChange={e => setFormName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Role</Label>
              <Select
                value={formCustomRoleId ? `custom-${formCustomRoleId}` : formRole}
                onValueChange={v => {
                  if (v === "admin") { setFormRole("admin"); setFormCustomRoleId(null); setFormCustomRoleName(null); }
                  else if (v === "viewer") { setFormRole("viewer"); setFormCustomRoleId(null); setFormCustomRoleName(null); }
                  else if (v.startsWith("custom-")) {
                    const id = Number(v.replace("custom-", ""));
                    const cr = (customRoles as Role[]).find(r => r.id === id);
                    setFormRole("viewer"); // custom roles are viewer-level
                    setFormCustomRoleId(id);
                    setFormCustomRoleName(cr?.name ?? null);
                  }
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Administrator</SelectItem>
                  <SelectItem value="viewer">Viewer (default)</SelectItem>
                  {(customRoles as Role[]).filter(r => r.isActive !== 0).map(r => (
                    <SelectItem key={r.id} value={`custom-${r.id}`}>{r.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {formCustomRoleId && (
                <p className="text-xs text-muted-foreground">Custom role — viewer-level access with custom permissions</p>
              )}
            </div>
            {!editUser && (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs">Password *</Label>
                  <Input
                    type="password"
                    placeholder="Enter password"
                    value={formPassword}
                    onChange={e => setFormPassword(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Confirm Password *</Label>
                  <Input
                    type="password"
                    placeholder="Confirm password"
                    value={formConfirm}
                    onChange={e => setFormConfirm(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { resetForm(); setShowForm(false); }}>Cancel</Button>
            <Button
              onClick={handleSubmit}
              disabled={isBusy}
              className="bg-[#18B7B5] hover:bg-[#14a3a1] text-white"
            >
              {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : editUser ? "Save Changes" : "Create User"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Password Dialog */}
      <Dialog open={showPasswordModal} onOpenChange={v => { setShowPasswordModal(v); if (!v) { setNewPassword(""); setConfirmNewPassword(""); } }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Key className="h-4 w-4" /> Change Password</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">New Password *</Label>
              <Input type="password" placeholder="Enter new password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Confirm New Password *</Label>
              <Input type="password" placeholder="Confirm new password" value={confirmNewPassword} onChange={e => setConfirmNewPassword(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPasswordModal(false)}>Cancel</Button>
            <Button
              onClick={handleChangePassword}
              disabled={changePassword.isPending}
              className="bg-[#18B7B5] hover:bg-[#14a3a1] text-white"
            >
              {changePassword.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Update Password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Deactivate Confirm */}
      <AlertDialog open={deactivateId !== null} onOpenChange={v => { if (!v) setDeactivateId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Status Change</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to change this user's status? They will {(users as User[]).find(u => u.id === deactivateId)?.status === "inactive" ? "regain" : "lose"} access to the system.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deactivateId && updateStatus.mutate({ id: deactivateId, status: (users as User[]).find(u => u.id === deactivateId)?.status === "inactive" ? "active" : "inactive" })}
              className="bg-[#18B7B5] hover:bg-[#14a3a1] text-white"
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
