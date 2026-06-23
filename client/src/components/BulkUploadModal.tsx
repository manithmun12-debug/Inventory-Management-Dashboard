import { useState, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import Papa from "papaparse";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, Download, X } from "lucide-react";

type Row = {
  sku: string;
  name: string;
  category?: string;
  unit?: string;
  currentStock?: number;
  lowStockThreshold?: number;
  _error?: string;
};

type Mode = "add_new" | "update_existing" | "skip_duplicates";

const TEMPLATE_HEADERS = ["sku", "name", "category", "unit", "currentStock", "lowStockThreshold"];
const SAMPLE_ROWS = [
  ["SKU001", "Sample Product A", "Electronics", "pcs", 100, 10],
  ["SKU002", "Sample Product B", "Office", "box", 50, 5],
];

function downloadTemplate() {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...SAMPLE_ROWS]);
  ws["!cols"] = TEMPLATE_HEADERS.map(() => ({ wch: 20 }));
  XLSX.utils.book_append_sheet(wb, ws, "Products");
  XLSX.writeFile(wb, "locstoc-bulk-upload-template.xlsx");
}

function parseRows(raw: any[]): Row[] {
  return raw.map((r, i) => {
    const sku = String(r.sku ?? r.SKU ?? "").trim();
    const name = String(r.name ?? r.Name ?? r.NAME ?? "").trim();
    const row: Row = {
      sku,
      name,
      category: r.category ?? r.Category ?? undefined,
      unit: r.unit ?? r.Unit ?? undefined,
      currentStock: r.currentStock !== undefined ? Number(r.currentStock) : (r["Current Stock"] !== undefined ? Number(r["Current Stock"]) : undefined),
      lowStockThreshold: r.lowStockThreshold !== undefined ? Number(r.lowStockThreshold) : (r["Low Stock Threshold"] !== undefined ? Number(r["Low Stock Threshold"]) : undefined),
    };
    if (!sku) row._error = "Missing SKU";
    else if (!name) row._error = "Missing Name";
    else if (row.currentStock !== undefined && isNaN(row.currentStock)) row._error = "Invalid currentStock";
    else if (row.lowStockThreshold !== undefined && isNaN(row.lowStockThreshold)) row._error = "Invalid lowStockThreshold";
    return row;
  }).filter(r => r.sku || r.name); // skip completely empty rows
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function BulkUploadModal({ open, onClose, onSuccess }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [mode, setMode] = useState<Mode>("skip_duplicates");
  const [fileName, setFileName] = useState("");
  const [step, setStep] = useState<"upload" | "preview" | "result">("upload");
  const [result, setResult] = useState<{ created: number; updated: number; skipped: number; errors: string[] } | null>(null);

  const utils = trpc.useUtils();
  const bulkUpload = trpc.products.bulkUpload.useMutation({
    onSuccess: (res) => {
      setResult(res);
      setStep("result");
      utils.products.list.invalidate();
      utils.dashboard.kpis.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const handleFile = (file: File) => {
    setFileName(file.name);
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "csv") {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (r) => { setRows(parseRows(r.data)); setStep("preview"); },
        error: () => toast.error("Failed to parse CSV"),
      });
    } else if (ext === "xlsx" || ext === "xls") {
      const reader = new FileReader();
      reader.onload = (e) => {
        const wb = XLSX.read(e.target?.result, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(ws);
        setRows(parseRows(data));
        setStep("preview");
      };
      reader.readAsBinaryString(file);
    } else {
      toast.error("Please upload a .csv, .xlsx, or .xls file");
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const validRows = rows.filter(r => !r._error);
  const errorRows = rows.filter(r => r._error);

  const handleImport = () => {
    if (validRows.length === 0) return;
    bulkUpload.mutate({
      rows: validRows.map(r => ({
        sku: r.sku,
        name: r.name,
        category: r.category,
        unit: r.unit,
        currentStock: r.currentStock,
        lowStockThreshold: r.lowStockThreshold,
      })),
      mode,
    });
  };

  const handleClose = () => {
    setRows([]);
    setFileName("");
    setStep("upload");
    setResult(null);
    onClose();
    if (step === "result") onSuccess();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#1E293B]">
            <FileSpreadsheet className="h-5 w-5" style={{ color: "#18B7B5" }} />
            Bulk Upload Products
          </DialogTitle>
        </DialogHeader>

        {step === "upload" && (
          <div className="space-y-5">
            {/* Template download */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#F0FDFC] border border-[#18B7B5]/20">
              <div>
                <p className="text-sm font-medium text-[#1E293B]">Download Template</p>
                <p className="text-xs text-[#64748B]">Use this template to format your data correctly</p>
              </div>
              <Button variant="outline" size="sm" onClick={downloadTemplate} className="gap-2 border-[#18B7B5] text-[#18B7B5] hover:bg-[#18B7B5] hover:text-white">
                <Download className="h-3.5 w-3.5" /> Template
              </Button>
            </div>

            {/* Drop zone */}
            <div
              onDrop={handleDrop}
              onDragOver={e => e.preventDefault()}
              onClick={() => fileRef.current?.click()}
              className="border-2 border-dashed border-[#E2E8F0] rounded-2xl p-10 text-center cursor-pointer hover:border-[#18B7B5] hover:bg-[#F0FDFC] transition-all"
            >
              <Upload className="h-10 w-10 mx-auto mb-3 text-[#94A3B8]" />
              <p className="text-sm font-medium text-[#1E293B]">Drop your file here or click to browse</p>
              <p className="text-xs text-[#94A3B8] mt-1">Supports .csv, .xlsx, .xls</p>
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={e => { if (e.target.files?.[0]) handleFile(e.target.files[0]); }} />
            </div>

            {/* Required columns */}
            <div>
              <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider mb-2">Required Columns</p>
              <div className="flex flex-wrap gap-2">
                {["sku *", "name *", "category", "unit", "currentStock", "lowStockThreshold"].map(col => (
                  <Badge key={col} variant="outline" className={col.includes("*") ? "border-[#18B7B5] text-[#18B7B5]" : ""}>{col}</Badge>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Badge className="bg-[#18B7B5] text-white">{validRows.length} valid</Badge>
                {errorRows.length > 0 && <Badge variant="destructive">{errorRows.length} errors</Badge>}
                <span className="text-xs text-[#64748B]">from {fileName}</span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => { setStep("upload"); setRows([]); setFileName(""); }}>
                <X className="h-4 w-4 mr-1" /> Change file
              </Button>
            </div>

            {/* Mode selector */}
            <div>
              <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wider mb-2">Duplicate Handling</p>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { value: "skip_duplicates", label: "Skip Duplicates", desc: "Keep existing, add new only" },
                  { value: "update_existing", label: "Update Existing", desc: "Overwrite matching SKUs" },
                  { value: "add_new", label: "Add New Only", desc: "Skip if SKU exists" },
                ] as const).map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setMode(opt.value)}
                    className="p-3 rounded-xl border text-left transition-all"
                    style={{
                      borderColor: mode === opt.value ? "#18B7B5" : "#E2E8F0",
                      background: mode === opt.value ? "#F0FDFC" : "white",
                    }}
                  >
                    <p className="text-xs font-semibold text-[#1E293B]">{opt.label}</p>
                    <p className="text-[10px] text-[#64748B] mt-0.5">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Preview table */}
            <div className="rounded-xl border border-[#E2E8F0] overflow-hidden">
              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-xs">
                  <thead className="bg-[#F8FAFC] sticky top-0">
                    <tr>
                      {["SKU", "Name", "Category", "Unit", "Stock", "Threshold", "Status"].map(h => (
                        <th key={h} className="px-3 py-2 text-left font-semibold text-[#64748B]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F8FAFC]">
                    {rows.map((r, i) => (
                      <tr key={i} className={r._error ? "bg-red-50" : ""}>
                        <td className="px-3 py-2 font-mono text-[#1E293B]">{r.sku}</td>
                        <td className="px-3 py-2 text-[#1E293B]">{r.name}</td>
                        <td className="px-3 py-2 text-[#64748B]">{r.category ?? "—"}</td>
                        <td className="px-3 py-2 text-[#64748B]">{r.unit ?? "—"}</td>
                        <td className="px-3 py-2 text-[#64748B]">{r.currentStock ?? 0}</td>
                        <td className="px-3 py-2 text-[#64748B]">{r.lowStockThreshold ?? 10}</td>
                        <td className="px-3 py-2">
                          {r._error
                            ? <span className="text-red-600 flex items-center gap-1"><AlertCircle className="h-3 w-3" />{r._error}</span>
                            : <span className="text-emerald-600 flex items-center gap-1"><CheckCircle2 className="h-3 w-3" />OK</span>
                          }
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {step === "result" && result && (
          <div className="space-y-4 py-4">
            <div className="flex items-center justify-center">
              <div className="rounded-full p-4 bg-[#D1FAE5]">
                <CheckCircle2 className="h-10 w-10 text-emerald-600" />
              </div>
            </div>
            <p className="text-center font-semibold text-[#1E293B]">Import Complete</p>
            <div className="grid grid-cols-3 gap-3">
              <div className="text-center p-4 rounded-xl bg-[#F0FDFC] border border-[#18B7B5]/20">
                <p className="text-2xl font-bold text-[#18B7B5]">{result.created}</p>
                <p className="text-xs text-[#64748B] mt-1">Created</p>
              </div>
              <div className="text-center p-4 rounded-xl bg-[#EDE9FE] border border-purple-200">
                <p className="text-2xl font-bold text-purple-600">{result.updated}</p>
                <p className="text-xs text-[#64748B] mt-1">Updated</p>
              </div>
              <div className="text-center p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <p className="text-2xl font-bold text-[#94A3B8]">{result.skipped}</p>
                <p className="text-xs text-[#64748B] mt-1">Skipped</p>
              </div>
            </div>
            {result.errors.length > 0 && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3">
                <p className="text-xs font-semibold text-red-700 mb-1">{result.errors.length} error(s):</p>
                <ul className="text-xs text-red-600 space-y-0.5">
                  {result.errors.map((e, i) => <li key={i}>• {e}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {step === "upload" && (
            <Button variant="outline" onClick={handleClose}>Cancel</Button>
          )}
          {step === "preview" && (
            <>
              <Button variant="outline" onClick={handleClose}>Cancel</Button>
              <Button
                onClick={handleImport}
                disabled={validRows.length === 0 || bulkUpload.isPending}
                style={{ background: "#18B7B5", color: "white" }}
                className="hover:opacity-90"
              >
                {bulkUpload.isPending ? "Importing…" : `Import ${validRows.length} Products`}
              </Button>
            </>
          )}
          {step === "result" && (
            <Button onClick={handleClose} style={{ background: "#18B7B5", color: "white" }} className="hover:opacity-90">
              Done
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
