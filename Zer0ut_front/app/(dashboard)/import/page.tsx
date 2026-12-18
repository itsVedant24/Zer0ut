"use client";

import React, { useState } from "react";
import { CheckCircle2, Upload } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";

interface PreviewResponse {
  totalRows: number;
  validCount: number;
  errorCount: number;
  validRows: Array<{
    rowNumber: number;
    data: {
      sku_code: string;
      name: string;
      category: string;
      unit_cost: number;
      selling_price: number;
      warehouse_code?: string;
      initial_qty?: number;
    };
  }>;
  errors: Array<{ rowNumber: number; skuCode?: string; issues: string[] }>;
}

export default function CsvImportPage() {
  const { toast } = useToast();
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [commitResult, setCommitResult] = useState<{
    importedSkus: number;
    ledgerEventsCreated: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCsvText(String(ev.target?.result ?? ""));
      setPreview(null);
      setCommitResult(null);
    };
    reader.readAsText(file);
  }

  async function handlePreview() {
    setError("");
    setCommitResult(null);
    setLoading(true);
    try {
      const data = await apiFetch<PreviewResponse>("/api/v1/import/csv", {
        method: "POST",
        body: JSON.stringify({ csvText, mode: "preview" }),
      });
      setPreview(data);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to validate CSV");
    } finally {
      setLoading(false);
    }
  }

  async function handleCommit() {
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch<{ importedSkus: number; ledgerEventsCreated: number }>(
        "/api/v1/import/csv",
        {
          method: "POST",
          body: JSON.stringify({ csvText, mode: "commit" }),
        }
      );
      setCommitResult(data);
      setPreview(null);
      toast({
        title: "CSV import committed",
        description: `${data.importedSkus} SKUs and ${data.ledgerEventsCreated} STOCK_IN events`,
        variant: "success",
      });
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Import failed";
      setError(msg);
      toast({ title: "CSV import failed", description: msg, variant: "error" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            CSV Bulk Import
          </h1>
          <p className="text-sm text-slate-400">
            Validate SKUs and initial warehouse stock balances before transactional commit
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {commitResult && (
        <Card className="p-4 border-emerald-500/30 bg-emerald-500/5 flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
          <div className="text-sm text-emerald-200">
            Successfully imported <strong>{commitResult.importedSkus}</strong> SKUs and
            recorded <strong>{commitResult.ledgerEventsCreated}</strong> initial{" "}
            <code className="font-mono">STOCK_IN</code> ledger entries.
          </div>
        </Card>
      )}

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer">
            <Upload className="h-3.5 w-3.5" />
            Upload .CSV file
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFileUpload} />
          </label>
          <span className="text-xs text-slate-500">
            Required headers: <code className="text-slate-300">sku_code, name, unit_cost, selling_price</code>
          </span>
        </div>

        <textarea
          rows={8}
          className="w-full rounded-lg border border-slate-800 bg-[#090d16] p-3 font-mono text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
          placeholder="Paste CSV content here..."
          value={csvText}
          onChange={(e) => {
            setCsvText(e.target.value);
            setPreview(null);
          }}
        />

        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            disabled={!csvText.trim() || loading}
            onClick={handlePreview}
          >
            Validate & Preview
          </Button>
          <Button
            disabled={!preview || preview.errorCount > 0 || preview.validCount === 0 || loading}
            onClick={handleCommit}
          >
            Commit Import ({preview?.validCount ?? 0} rows)
          </Button>
        </div>
      </Card>

      {preview && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <Badge variant="cyan">{preview.validCount} valid</Badge>
            <Badge variant={preview.errorCount > 0 ? "danger" : "success"}>
              {preview.errorCount} errors
            </Badge>
          </div>

          {preview.errors.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase text-rose-400">
                Row-Level Validation Errors
              </h3>
              {preview.errors.map((err) => (
                <div
                  key={err.rowNumber}
                  className="rounded border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-xs text-rose-300"
                >
                  Row {err.rowNumber} {err.skuCode ? `(${err.skuCode})` : ""}:{" "}
                  {err.issues.join("; ")}
                </div>
              ))}
            </div>
          )}

          {preview.validRows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 text-slate-400 uppercase">
                  <tr>
                    <th className="py-2 pr-3">Row</th>
                    <th className="py-2 pr-3">SKU</th>
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Warehouse</th>
                    <th className="py-2 text-right">Initial Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {preview.validRows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="py-2 pr-3 text-slate-500">{r.rowNumber}</td>
                      <td className="py-2 pr-3 font-mono text-cyan-300">{r.data.sku_code}</td>
                      <td className="py-2 pr-3 text-slate-200">{r.data.name}</td>
                      <td className="py-2 pr-3 text-slate-400">{r.data.category}</td>
                      <td className="py-2 pr-3 font-mono text-slate-300">
                        {r.data.warehouse_code || "Default"}
                      </td>
                      <td className="py-2 text-right font-mono text-emerald-400">
                        {r.data.initial_qty ?? 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
