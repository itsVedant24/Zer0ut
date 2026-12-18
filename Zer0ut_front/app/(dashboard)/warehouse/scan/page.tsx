"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Camera, CheckCircle2, QrCode } from "lucide-react";
import { Button, Card, Input, Select } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { ScanEvent, useBarcodeScanner } from "@/hooks/useBarcodeScanner";

interface Warehouse {
  id: string;
  code: string;
  name: string;
}

export default function MobileWarehouseScannerPage() {
  const { toast } = useToast();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseCode, setWarehouseCode] = useState("");
  const [skuCode, setSkuCode] = useState("");
  const [resolvedName, setResolvedName] = useState("");
  const [actionType, setActionType] = useState<"STOCK_IN" | "SALE" | "DAMAGED">("STOCK_IN");
  const [qty, setQty] = useState("1");
  const [submitting, setSubmitting] = useState(false);

  const handleWarehouseScan = useCallback(
    async (ev: ScanEvent) => {
      setSkuCode(ev.code);
      try {
        const prod = await apiFetch<{ skuCode: string; name: string }>(
          `/api/v1/products/resolve?code=${encodeURIComponent(ev.code)}`
        );
        setSkuCode(prod.skuCode);
        setResolvedName(prod.name);
        toast({
          title: `Scanned (${ev.source}): ${prod.name}`,
          description: `SKU: ${prod.skuCode}`,
          variant: "success",
        });
      } catch {
        setResolvedName("");
        toast({
          title: `Code captured (${ev.source}): ${ev.code}`,
          description: "Product not matched in catalog — verify code before committing",
          variant: "warning",
        });
      }
    },
    [toast]
  );

  const {
    videoRef,
    cameraActive: scanning,
    startCameraScan,
  } = useBarcodeScanner({
    enabled: true,
    onScan: (ev) => {
      void handleWarehouseScan(ev);
    },
    onCameraError: (msg) => {
      toast({ title: "Scanner Notice", description: msg, variant: "warning" });
    },
  });

  useEffect(() => {
    apiFetch<Warehouse[]>("/api/v1/warehouses")
      .then((list) => {
        setWarehouses(list);
        if (list.length > 0) setWarehouseCode(list[0].code);
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!skuCode.trim() || !warehouseCode) return;
    setSubmitting(true);
    try {
      const signedDelta = actionType === "STOCK_IN" ? Math.abs(Number(qty)) : -Math.abs(Number(qty));
      await apiFetch("/api/v1/ledger/events", {
        method: "POST",
        body: JSON.stringify({
          skuCode: skuCode.trim().toUpperCase(),
          warehouseCode,
          type: actionType,
          quantityDelta: signedDelta,
          referenceType: "PWA_SCANNER",
          notes: "Executed via mobile warehouse scanner",
        }),
      });
      toast({
        title: `${actionType} recorded`,
        description: `${skuCode.toUpperCase()} (${signedDelta} units @ ${warehouseCode})`,
        variant: "success",
      });
      setSkuCode("");
      setResolvedName("");
      setQty("1");
    } catch (err) {
      toast({
        title: "Scan commit failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-white flex items-center gap-2">
          <QrCode className="h-5 w-5 text-cyan-400" />
          Warehouse Scanner (PWA)
        </h1>
        <p className="text-xs text-zinc-400">
          Touch-first barcode/QR scanning for instant Stock-In, Pick/Sale, and Damage logging
        </p>
      </div>

      <Card className="p-4 space-y-3">
        {scanning ? (
          <video ref={videoRef} className="w-full h-48 rounded-md bg-black object-cover border border-[#262626]" />
        ) : (
          <Button type="button" variant="secondary" className="w-full py-3" onClick={startCameraScan}>
            <Camera className="h-4 w-4 text-cyan-400" />
            Tap to Scan Barcode / QR
          </Button>
        )}
      </Card>

      <Card className="p-5">
        {resolvedName && (
          <div className="mb-3 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-300">
            Resolved Product: <span className="font-semibold text-white">{resolvedName}</span>
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Warehouse</label>
            <Select value={warehouseCode} onChange={(e) => setWarehouseCode(e.target.value)}>
              {warehouses.map((w) => (
                <option key={w.id} value={w.code}>
                  {w.code} — {w.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">SKU / Barcode</label>
            <Input
              required
              placeholder="Scan or type SKU code"
              value={skuCode}
              onChange={(e) => setSkuCode(e.target.value)}
              className="py-3 text-base font-mono"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Action</label>
              <Select
                value={actionType}
                onChange={(e) => setActionType(e.target.value as "STOCK_IN" | "SALE" | "DAMAGED")}
                className="py-2.5"
              >
                <option value="STOCK_IN">Stock-In (+)</option>
                <option value="SALE">Pick / Out (-)</option>
                <option value="DAMAGED">Damaged (-)</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Quantity</label>
              <Input
                type="number"
                min="1"
                required
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="py-2.5 font-mono text-base"
              />
            </div>
          </div>

          <Button type="submit" className="w-full py-3" disabled={submitting}>
            <CheckCircle2 className="h-4 w-4" />
            {submitting ? "Recording..." : "Commit Scan to Ledger"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
