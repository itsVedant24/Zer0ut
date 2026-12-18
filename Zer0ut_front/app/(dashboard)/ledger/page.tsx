"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";
import { formatDateTime } from "@/lib/utils";

interface LedgerEntry {
  id: string;
  type: string;
  quantityDelta: number;
  referenceType: string;
  referenceId: string;
  notes: string;
  createdAt: string;
  skuCode: string;
  productName: string;
  warehouseCode: string;
  warehouseName: string;
  actorName: string | null;
}

export default function LedgerPage() {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [warehouses, setWarehouses] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [warehouseId, setWarehouseId] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        warehouseId,
        type,
        from,
        to,
        page: String(page - 1),
        size: "25",
      });
      const data = await apiFetch<{ entries: LedgerEntry[]; totalPages: number }>(
        `/api/v1/ledger?${params}`
      );
      setEntries(data.entries);
      setTotalPages(Math.max(1, data.totalPages));
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [warehouseId, type, from, to, page]);

  useEffect(() => {
    queueMicrotask(() => { void loadLedger(); });
  }, [loadLedger]);

  useEffect(() => {
    apiFetch<Array<{ id: string; code: string; name: string }>>("/api/v1/warehouses")
      .then(setWarehouses)
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Append-Only Stock Ledger
        </h1>
        <p className="text-sm text-slate-400">
          Immutable audit log of every stock movement across all warehouses
        </p>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <Select value={warehouseId} onChange={(e) => { setWarehouseId(e.target.value); setPage(1); }}>
            <option value="ALL">All Warehouses</option>
            {warehouses.map((wh) => (
              <option key={wh.id} value={wh.id}>
                {wh.code} — {wh.name}
              </option>
            ))}
          </Select>
          <Select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
            <option value="ALL">All Event Types</option>
            <option value="STOCK_IN">STOCK_IN</option>
            <option value="SALE">SALE</option>
            <option value="TRANSFER_IN">TRANSFER_IN</option>
            <option value="TRANSFER_OUT">TRANSFER_OUT</option>
            <option value="ADJUSTMENT">ADJUSTMENT</option>
            <option value="RETURN">RETURN</option>
            <option value="DAMAGED">DAMAGED</option>
          </Select>
          <Input
            type="date"
            value={from}
            onChange={(e) => { setFrom(e.target.value); setPage(1); }}
            title="From date"
          />
          <Input
            type="date"
            value={to}
            onChange={(e) => { setTo(e.target.value); setPage(1); }}
            title="To date"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-[#1f1f1f] bg-[#0a0a0a] text-xs uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Delta</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Actor / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading ledger...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No ledger entries found.
                  </td>
                </tr>
              ) : (
                entries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">
                      {formatDateTime(e.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-cyan-300">
                        {e.skuCode}
                      </span>
                      <div className="text-xs text-slate-400 truncate max-w-[180px]">
                        {e.productName}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {e.warehouseCode}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={e.quantityDelta > 0 ? "cyan" : "default"}>
                        {e.type}
                      </Badge>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${
                        e.quantityDelta > 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {e.quantityDelta > 0 ? `+${e.quantityDelta}` : e.quantityDelta}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-400">
                      {e.referenceType}
                      {e.referenceId ? `:${e.referenceId}` : ""}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      <div className="text-slate-200">{e.actorName ?? "API / System"}</div>
                      <div className="truncate max-w-[220px]">{e.notes || "—"}</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
