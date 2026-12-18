"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, PackageCheck, Send, Sparkles } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatCurrency, formatDateTime } from "@/lib/utils";

interface PoItem {
  id: string;
  skuCode: string;
  productName: string;
  warehouseCode: string;
  requestedQty: number;
  moqApplied: number;
  casePackApplied: number;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  adjustmentReason: string;
}

interface PurchaseOrder {
  id: string;
  poNumber: string;
  status: string;
  supplierName: string;
  supplierEmail: string;
  totalAmount: number;
  notes: string;
  createdAt: string;
  items: PoItem[];
}

export default function PurchaseOrdersPage() {
  const { toast } = useToast();
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    const data = await apiFetch<PurchaseOrder[]>("/api/v1/purchase-orders").catch(() => []);
    setOrders(data);
  }, []);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  async function handleGenerate() {
    setGenerating(true);
    try {
      const res = await apiFetch<{ createdCount: number }>(
        "/api/v1/purchase-orders/generate-drafts",
        { method: "POST" }
      );
      toast({
        title: `Generated ${res.createdCount} draft PO(s)`,
        description: "Grouped by supplier with MOQ and case-pack rounding",
        variant: res.createdCount > 0 ? "success" : "info",
      });
      await load();
    } catch (err) {
      toast({
        title: "PO generation failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setGenerating(false);
    }
  }

  async function handleApproveSend(id: string, poNumber: string) {
    try {
      await apiFetch(`/api/v1/purchase-orders/${id}/approve-send`, { method: "POST" });
      toast({
        title: `${poNumber} approved & dispatched`,
        description: "Supplier email notification queued",
        variant: "success",
      });
      await load();
    } catch (err) {
      toast({
        title: "Approval failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  async function handleReceive(id: string, poNumber: string) {
    try {
      await apiFetch(`/api/v1/purchase-orders/${id}/receive`, { method: "POST" });
      toast({
        title: `${poNumber} received`,
        description: "STOCK_IN ledger entries recorded atomically",
        variant: "success",
      });
      await load();
    } catch (err) {
      toast({
        title: "Receipt failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            Automated Purchase Orders
          </h1>
          <p className="text-xs text-zinc-400">
            Supplier-grouped PO drafts with MOQ &amp; case-pack rounding and one-click dispatch
          </p>
        </div>
        <Button size="sm" onClick={handleGenerate} disabled={generating}>
          <Sparkles className="h-3.5 w-3.5" />
          {generating ? "Scanning..." : "Generate Draft POs"}
        </Button>
      </div>

      {orders.length === 0 ? (
        <Card className="p-10 text-center text-xs text-zinc-500">
          No purchase orders yet. Click &quot;Generate Draft POs&quot; to scan for SKUs below their dynamic reorder point.
        </Card>
      ) : (
        <div className="space-y-4">
          {orders.map((po) => (
            <Card key={po.id} className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-bold text-cyan-400">
                      {po.poNumber}
                    </span>
                    <Badge
                      variant={
                        po.status === "RECEIVED"
                          ? "success"
                          : po.status === "SENT_TO_SUPPLIER"
                          ? "blue"
                          : "warning"
                      }
                    >
                      {po.status}
                    </Badge>
                    <span className="text-sm font-medium text-white">{po.supplierName}</span>
                  </div>
                  <p className="text-xs text-zinc-500">
                    {po.supplierEmail || "No supplier email"} • Created {formatDateTime(po.createdAt)} • Total{" "}
                    <span className="text-zinc-200 font-mono tabular-nums">
                      {formatCurrency(Number(po.totalAmount))}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {po.status === "DRAFT" && (
                    <Button
                      size="sm"
                      onClick={() => handleApproveSend(po.id, po.poNumber)}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Approve &amp; Send Email
                    </Button>
                  )}
                  {(po.status === "SENT_TO_SUPPLIER" || po.status === "APPROVED") && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleReceive(po.id, po.poNumber)}
                    >
                      <PackageCheck className="h-3.5 w-3.5 text-emerald-400" />
                      Mark Received
                    </Button>
                  )}
                  {po.status === "RECEIVED" && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Stocked In
                    </span>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-zinc-500 uppercase border-b border-[#1f1f1f]">
                    <tr>
                      <th className="py-2 pr-3">SKU</th>
                      <th className="py-2 pr-3">Warehouse</th>
                      <th className="py-2 pr-3 text-right">Net Need</th>
                      <th className="py-2 pr-3 text-right">Ordered Qty</th>
                      <th className="py-2 pr-3">MOQ / Case-Pack Rule</th>
                      <th className="py-2 text-right">Unit Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1f1f1f]">
                    {po.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 pr-3 font-mono text-cyan-400">{item.skuCode}</td>
                        <td className="py-2 pr-3 font-mono text-zinc-300">{item.warehouseCode}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-zinc-400">
                          {item.requestedQty}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums font-semibold text-white">
                          {item.orderedQty}
                        </td>
                        <td className="py-2 pr-3 text-zinc-400">{item.adjustmentReason}</td>
                        <td className="py-2 text-right font-mono tabular-nums text-zinc-300">
                          {formatCurrency(Number(item.unitCost))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
