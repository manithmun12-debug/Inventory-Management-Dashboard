import { useState, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ClipboardList, Loader2, Search, X } from "lucide-react";

const actionColors: Record<string, string> = {
  CREATE: "border-emerald-300 text-emerald-700 bg-emerald-50",
  UPDATE: "border-blue-300 text-blue-700 bg-blue-50",
  DELETE: "border-red-300 text-red-700 bg-red-50",
  RECEIVE: "border-purple-300 text-purple-700 bg-purple-50",
  EXPORT: "border-amber-300 text-amber-700 bg-amber-50",
  STATUS_UPDATE: "border-cyan-300 text-cyan-700 bg-cyan-50",
};

export default function RecordTracker() {
  const { data: logs = [], isLoading } = trpc.auditLogs.list.useQuery({ limit: 500 });
  const [search, setSearch] = useState("");
  const [filterAction, setFilterAction] = useState("all");
  const [filterModule, setFilterModule] = useState("all");

  const uniqueActions = useMemo(() => {
    const set = new Set<string>();
    (logs as any[]).forEach((l: any) => { if (l.action) set.add(l.action); });
    return Array.from(set).sort();
  }, [logs]);

  const uniqueModules = useMemo(() => {
    const set = new Set<string>();
    (logs as any[]).forEach((l: any) => { if (l.module) set.add(l.module); });
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    return (logs as any[]).filter((l: any) => {
      const q = search.toLowerCase();
      const matchSearch = !search ||
        (l.actor ?? "").toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q) ||
        (l.description ?? "").toLowerCase().includes(q);
      const matchAction = filterAction === "all" || l.action === filterAction;
      const matchModule = filterModule === "all" || l.module === filterModule;
      return matchSearch && matchAction && matchModule;
    });
  }, [logs, search, filterAction, filterModule]);

  const hasFilters = search || filterAction !== "all" || filterModule !== "all";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <ClipboardList className="h-6 w-6" /> Record Tracker
        </h1>
        <p className="text-muted-foreground text-sm mt-1">Full audit log of all create, update, and delete actions</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by actor, module, description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={filterAction} onValueChange={setFilterAction}>
          <SelectTrigger className="w-40 h-9 text-sm"><SelectValue placeholder="All Actions" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Actions</SelectItem>
            {uniqueActions.map(a => (
              <SelectItem key={a} value={a}>{a}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterModule} onValueChange={setFilterModule}>
          <SelectTrigger className="w-48 h-9 text-sm"><SelectValue placeholder="All Modules" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Modules</SelectItem>
            {uniqueModules.map(m => (
              <SelectItem key={m} value={m}>{m}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setFilterAction("all"); setFilterModule("all"); }}>
            <X className="h-4 w-4 mr-1" /> Clear
          </Button>
        )}
        <Badge variant="outline" className="text-muted-foreground ml-auto">{filtered.length} entries</Badge>
      </div>

      <Card className="border-0 shadow-sm">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
              <ClipboardList className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-sm">No audit records found</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ID</TableHead>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Module</TableHead>
                  <TableHead>Target ID</TableHead>
                  <TableHead>Description</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-muted-foreground text-xs">#{log.id}</TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </TableCell>
                    <TableCell className="font-medium text-sm">{log.actor}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={actionColors[log.action] ?? ""}>
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">{log.module}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{log.targetId ?? "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground max-w-xs truncate">
                      {log.description ?? "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
