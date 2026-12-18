"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeftRight, Camera, Plus, Search, SlidersHorizontal } from "lucide-react";
import { Badge, Button, Card, Input, Modal, Select } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatCurrency, getStockHealth } from "@/lib/utils";
import { useBarcodeScanner } from "@/hooks/useBarcodeScanner";

interface Warehouse {
  id: string;
  code: string;
  name: string;
}

interface Supplier {
  id: string;
  name: string;
}

interface Product {
  id: string;
  skuCode: string;
  barcode?: string | null;
  name: string;
  category: string;
  unitCost: number;
  sellingPrice: number;
  reorderPointStatic: number;
  deadStockDaysThreshold: number;
  hasExpiry: boolean;
  isActive: boolean;
  supplier: { id: string; name: string } | null;
  inventoryBalances: Array<{
    warehouseId: string;
    warehouseCode: string;
    warehouseName: string;
    onHandQty: number;
    availableQty: number;
  }>;
}

function InventoryContent() {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get("search") ?? "";
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState(urlSearch);
  const [category, setCategory] = useState("ALL");
  const [warehouseId, setWarehouseId] = useState("ALL");
  const [status, setStatus] = useState("active");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [skuModalOpen, setSkuModalOpen] = useState(false);
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [manualScanCode, setManualScanCode] = useState("");
  const [checkingScan, setCheckingScan] = useState(false);
  const [duplicateMatch, setDuplicateMatch] = useState<Product | null>(null);

  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  // Create SKU form
  const [skuForm, setSkuForm] = useState({
    skuCode: "",
    barcode: "",
    hsnCode: "",
    name: "",
    category: "General",
    unitCost: "0",
    sellingPrice: "0",
    supplierId: "",
    reorderPointStatic: "10",
    deadStockDaysThreshold: "60",
    hasExpiry: false,
  });

  // Quick ledger form
  const [ledgerForm, setLedgerForm] = useState({
    warehouseId: "",
    type: "STOCK_IN",
    quantityDelta: "10",
    batchNumber: "",
    expiryDate: "",
    notes: "",
  });

  // Transfer form
  const [transferForm, setTransferForm] = useState({
    fromWarehouseId: "",
    toWarehouseId: "",
    quantity: "5",
    notes: "",
  });

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search,
        category,
        warehouseId,
        status,
        page: String(page - 1),
        size: "15",
      });
      const data = await apiFetch<{
        products: Product[];
        categories: string[];
        totalPages: number;
      }>(`/api/v1/products?${params}`);
      setProducts(data.products);
      setCategories(data.categories);
      setTotalPages(Math.max(1, data.totalPages));
    } catch {
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [search, category, warehouseId, status, page]);

  useEffect(() => {
    queueMicrotask(() => {
      setSearch(urlSearch);
      setPage(1);
    });
  }, [urlSearch]);

  useEffect(() => {
    queueMicrotask(() => { void loadProducts(); });
  }, [loadProducts]);

  useEffect(() => {
    Promise.all([
      apiFetch<Warehouse[]>("/api/v1/warehouses").catch(() => []),
      apiFetch<Supplier[]>("/api/v1/suppliers").catch(() => []),
    ]).then(([whData, supData]) => {
      setWarehouses(whData);
      if (whData.length > 0) {
        setLedgerForm((f) => ({ ...f, warehouseId: whData[0].id }));
        setTransferForm((f) => ({
          ...f,
          fromWarehouseId: whData[0].id,
          toWarehouseId: whData[1]?.id ?? whData[0].id,
        }));
      }
      setSuppliers(supData);
    });
  }, []);

  const stopCameraRef = useCallback(() => {
    // placeholder replaced by hook
  }, []);

  const verifyScannedBarcode = useCallback(
    async (rawCode: string, onSuccessClose?: () => void) => {
      const code = rawCode.trim();
      if (!code) {
        toast({ title: "Enter or scan a barcode", variant: "warning" });
        return;
      }
      setCheckingScan(true);
      setDuplicateMatch(null);
      try {
        const res = await apiFetch<{ exists: boolean; product?: Product }>(
          `/api/v1/products/lookup?code=${encodeURIComponent(code)}`
        );
        if (res.exists && res.product) {
          setDuplicateMatch(res.product);
          toast({
            title: `Barcode already exists: ${res.product.name} (${res.product.skuCode})`,
            description: "Cannot create a duplicate SKU for an existing barcode.",
            variant: "warning",
          });
          return;
        }
        onSuccessClose?.();
        setScanModalOpen(false);
        setManualScanCode("");
        setErrorMsg("");
        setSkuForm({
          skuCode: "",
          barcode: code,
          hsnCode: "",
          name: "",
          category: "General",
          unitCost: "0",
          sellingPrice: "0",
          supplierId: "",
          reorderPointStatic: "10",
          deadStockDaysThreshold: "60",
          hasExpiry: false,
        });
        setSkuModalOpen(true);
        toast({
          title: `New barcode: ${code}`,
          description: "Barcode pre-filled. Complete the remaining SKU details.",
          variant: "success",
        });
      } catch (err) {
        const msg = err instanceof ApiClientError ? err.message : "Failed to verify barcode";
        toast({ title: "Barcode lookup failed", description: msg, variant: "error" });
      } finally {
        setCheckingScan(false);
      }
    },
    [toast]
  );

  const {
    videoRef,
    cameraActive,
    startCameraScan,
    stopCameraScan: stopCamera,
  } = useBarcodeScanner({
    enabled: scanModalOpen,
    onScan: (ev) => {
      setManualScanCode(ev.code);
      void verifyScannedBarcode(ev.code);
    },
    onCameraError: (msg) => {
      toast({ title: "Scanner Notice", description: msg, variant: "warning" });
    },
  });
  void stopCameraRef;

  function openScanModal() {
    setDuplicateMatch(null);
    setManualScanCode("");
    setScanModalOpen(true);
    setTimeout(() => {
      void startCameraScan();
    }, 80);
  }

  function closeScanModal() {
    stopCamera();
    setScanModalOpen(false);
  }

  async function handleCreateSku(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    try {
      await apiFetch("/api/v1/products", {
        method: "POST",
        body: JSON.stringify({
          ...skuForm,
          unitCost: Number(skuForm.unitCost),
          sellingPrice: Number(skuForm.sellingPrice),
          reorderPointStatic: Number(skuForm.reorderPointStatic),
          deadStockDaysThreshold: Number(skuForm.deadStockDaysThreshold),
          supplierId: skuForm.supplierId || null,
        }),
      });
      setSkuModalOpen(false);
      toast({ title: "SKU created", description: `${skuForm.skuCode.toUpperCase()} added to catalog`, variant: "success" });
      setSkuForm({
        skuCode: "",
        barcode: "",
        hsnCode: "",
        name: "",
        category: "General",
        unitCost: "0",
        sellingPrice: "0",
        supplierId: "",
        reorderPointStatic: "10",
        deadStockDaysThreshold: "60",
        hasExpiry: false,
      });
      loadProducts();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Failed to create SKU";
      setErrorMsg(msg);
      toast({ title: "Could not create SKU", description: msg, variant: "error" });
    }
  }

  async function handleLedgerSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProduct) return;
    setErrorMsg("");
    try {
      await apiFetch("/api/v1/ledger/events", {
        method: "POST",
        body: JSON.stringify({
          productId: selectedProduct.id,
          warehouseId: ledgerForm.warehouseId,
          type: ledgerForm.type,
          quantityDelta: Number(ledgerForm.quantityDelta),
          batchNumber: ledgerForm.batchNumber || undefined,
          expiryDate: ledgerForm.expiryDate
            ? new Date(ledgerForm.expiryDate).toISOString()
            : undefined,
          notes: ledgerForm.notes,
        }),
      });
      setLedgerModalOpen(false);
      toast({
        title: `${ledgerForm.type} recorded`,
        description: `${selectedProduct.skuCode} (${ledgerForm.quantityDelta} units)`,
        variant: "success",
      });
      loadProducts();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Failed to record ledger event";
      setErrorMsg(msg);
      toast({ title: "Ledger mutation rejected", description: msg, variant: "error" });
    }
  }

  async function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProduct) return;
    setErrorMsg("");
    try {
      await apiFetch("/api/v1/ledger/transfer", {
        method: "POST",
        body: JSON.stringify({
          productId: selectedProduct.id,
          fromWarehouseId: transferForm.fromWarehouseId,
          toWarehouseId: transferForm.toWarehouseId,
          quantity: Number(transferForm.quantity),
          notes: transferForm.notes,
        }),
      });
      setTransferModalOpen(false);
      toast({
        title: "Transfer completed",
        description: `${transferForm.quantity} units of ${selectedProduct.skuCode} transferred atomically`,
        variant: "success",
      });
      loadProducts();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Transfer failed";
      setErrorMsg(msg);
      toast({ title: "Transfer failed", description: msg, variant: "error" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Inventory & SKU Catalog
          </h1>
          <p className="text-sm text-slate-400">
            Multi-warehouse stock visibility, reorder thresholds, and atomic stock actions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={openScanModal}>
            <Camera className="h-4 w-4 text-cyan-400" />
            Scan Barcode
          </Button>
          <Button onClick={() => { setErrorMsg(""); setSkuModalOpen(true); }}>
            <Plus className="h-4 w-4" />
            New SKU
          </Button>
        </div>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-500 absolute left-3 top-2.5" />
            <Input
              placeholder="Search SKU or name..."
              className="pl-9"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <Select value={warehouseId} onChange={(e) => { setWarehouseId(e.target.value); setPage(1); }}>
            <option value="ALL">All Warehouses</option>
            {warehouses.map((wh) => (
              <option key={wh.id} value={wh.id}>
                {wh.code} — {wh.name}
              </option>
            ))}
          </Select>
          <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
            <option value="ALL">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="active">Active SKUs</option>
            <option value="inactive">Inactive SKUs</option>
            <option value="ALL">All Statuses</option>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-[#1f1f1f] bg-[#0a0a0a] text-xs uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Cost / Price</th>
                <th className="px-4 py-3">Warehouse Balances</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    Loading inventory...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No SKUs match your filters.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const totalAvail = p.inventoryBalances.reduce((s, b) => s + b.availableQty, 0);
                  const health = getStockHealth(totalAvail, p.reorderPointStatic);
                  return (
                    <tr key={p.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-cyan-300">
                        {p.skuCode}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-white">{p.name}</div>
                        <div className="text-xs text-slate-500">
                          {p.supplier?.name ?? "No supplier"} • ROP: {p.reorderPointStatic}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="default">{p.category}</Badge>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-xs text-slate-300">
                        <div>{formatCurrency(Number(p.unitCost))}</div>
                        <div className="text-slate-500">{formatCurrency(Number(p.sellingPrice))}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {p.inventoryBalances.length === 0 ? (
                            <span className="text-xs text-slate-500">0 units</span>
                          ) : (
                            p.inventoryBalances.map((b) => (
                              <span
                                key={b.warehouseId}
                                className="inline-flex items-center gap-1 rounded bg-slate-800/90 px-2 py-0.5 text-xs font-mono text-slate-200"
                              >
                                <span className="text-slate-400">{b.warehouseCode}:</span>
                                <span className={b.availableQty <= p.reorderPointStatic ? "text-amber-300" : "text-cyan-300"}>
                                  {b.availableQty}
                                </span>
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={health.variant}>{health.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setSelectedProduct(p);
                              setErrorMsg("");
                              setLedgerModalOpen(true);
                            }}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Adjust
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setSelectedProduct(p);
                              setErrorMsg("");
                              setTransferModalOpen(true);
                            }}
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            Transfer
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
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

      <Modal open={scanModalOpen} onClose={closeScanModal} title="Scan Barcode for New SKU">
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-lg border border-[#1f1f1f] bg-[#000000]">
            {cameraActive ? (
              <video ref={videoRef} className="h-52 w-full object-cover" muted playsInline />
            ) : (
              <div className="flex h-36 flex-col items-center justify-center gap-2 text-xs text-zinc-500">
                <Camera className="h-6 w-6 text-zinc-600" />
                <span>Camera inactive. Click &quot;Start Camera&quot; or enter barcode below.</span>
                <Button type="button" size="sm" variant="secondary" onClick={startCameraScan}>
                  <Camera className="h-3.5 w-3.5 text-cyan-400" />
                  Start Camera
                </Button>
              </div>
            )}
          </div>

          {duplicateMatch && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs space-y-2">
              <div className="font-semibold text-amber-300">
                Barcode already exists: {duplicateMatch.name} ({duplicateMatch.skuCode})
              </div>
              <div className="text-zinc-300 tabular-nums">
                Category: {duplicateMatch.category} • Price: {formatCurrency(Number(duplicateMatch.sellingPrice))}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    closeScanModal();
                    setSearch(duplicateMatch.skuCode);
                    setPage(1);
                  }}
                >
                  View in Catalog
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    closeScanModal();
                    setSelectedProduct(duplicateMatch);
                    setErrorMsg("");
                    setLedgerForm((f) => ({ ...f, type: "STOCK_IN" }));
                    setLedgerModalOpen(true);
                  }}
                >
                  Restock Existing SKU
                </Button>
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void verifyScannedBarcode(manualScanCode);
            }}
            className="space-y-2"
          >
            <label className="block text-xs text-zinc-400">
              Manual Barcode / Scanner Input Fallback
            </label>
            <div className="flex gap-2">
              <Input
                placeholder="Scan or type barcode (e.g. 8901234567890)"
                value={manualScanCode}
                onChange={(e) => setManualScanCode(e.target.value)}
              />
              <Button type="submit" disabled={checkingScan || !manualScanCode.trim()}>
                {checkingScan ? "Checking..." : "Check & Continue"}
              </Button>
            </div>
          </form>
        </div>
      </Modal>

      <Modal open={skuModalOpen} onClose={() => setSkuModalOpen(false)} title="Create New SKU">
        <form onSubmit={handleCreateSku} className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">SKU Code</label>
              <Input
                required
                placeholder="ELEC-9001"
                value={skuForm.skuCode}
                onChange={(e) => setSkuForm({ ...skuForm, skuCode: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Barcode (Optional)</label>
              <Input
                placeholder="8901234567890"
                value={skuForm.barcode}
                onChange={(e) => setSkuForm({ ...skuForm, barcode: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">HSN / SAC</label>
              <Input
                placeholder="210690"
                value={skuForm.hsnCode}
                onChange={(e) => setSkuForm({ ...skuForm, hsnCode: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Category</label>
              <Input
                required
                value={skuForm.category}
                onChange={(e) => setSkuForm({ ...skuForm, category: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Product Name</label>
            <Input
              required
              placeholder="Industrial Barcode Scanner"
              value={skuForm.name}
              onChange={(e) => setSkuForm({ ...skuForm, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Unit Cost (₹)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={skuForm.unitCost}
                onChange={(e) => setSkuForm({ ...skuForm, unitCost: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Selling Price (₹)</label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={skuForm.sellingPrice}
                onChange={(e) => setSkuForm({ ...skuForm, sellingPrice: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Reorder Point</label>
              <Input
                type="number"
                min="0"
                value={skuForm.reorderPointStatic}
                onChange={(e) => setSkuForm({ ...skuForm, reorderPointStatic: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Dead Stock Days</label>
              <Input
                type="number"
                min="1"
                value={skuForm.deadStockDaysThreshold}
                onChange={(e) => setSkuForm({ ...skuForm, deadStockDaysThreshold: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Supplier</label>
              <Select
                value={skuForm.supplierId}
                onChange={(e) => setSkuForm({ ...skuForm, supplierId: e.target.value })}
              >
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={skuForm.hasExpiry}
              onChange={(e) => setSkuForm({ ...skuForm, hasExpiry: e.target.checked })}
            />
            Track batch expiry dates
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSkuModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create SKU</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={ledgerModalOpen}
        onClose={() => setLedgerModalOpen(false)}
        title={`Record Stock Event — ${selectedProduct?.skuCode ?? ""}`}
      >
        <form onSubmit={handleLedgerSubmit} className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}
          <div>
            <label className="block text-xs text-slate-400 mb-1">Warehouse</label>
            <Select
              value={ledgerForm.warehouseId}
              onChange={(e) => setLedgerForm({ ...ledgerForm, warehouseId: e.target.value })}
            >
              {warehouses.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.code} — {wh.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Event Type</label>
              <Select
                value={ledgerForm.type}
                onChange={(e) => setLedgerForm({ ...ledgerForm, type: e.target.value })}
              >
                <option value="STOCK_IN">STOCK_IN (+)</option>
                <option value="SALE">SALE (-)</option>
                <option value="RETURN">RETURN (+)</option>
                <option value="DAMAGED">DAMAGED (-)</option>
                <option value="ADJUSTMENT">ADJUSTMENT (+/-)</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Quantity</label>
              <Input
                type="number"
                required
                value={ledgerForm.quantityDelta}
                onChange={(e) => setLedgerForm({ ...ledgerForm, quantityDelta: e.target.value })}
              />
            </div>
          </div>
          {selectedProduct?.hasExpiry && ledgerForm.type === "STOCK_IN" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Batch Number</label>
                <Input
                  placeholder="LOT-2026-01"
                  value={ledgerForm.batchNumber}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, batchNumber: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Expiry Date</label>
                <Input
                  type="date"
                  value={ledgerForm.expiryDate}
                  onChange={(e) => setLedgerForm({ ...ledgerForm, expiryDate: e.target.value })}
                />
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs text-slate-400 mb-1">Notes</label>
            <Input
              placeholder="Reason or PO/Order reference"
              value={ledgerForm.notes}
              onChange={(e) => setLedgerForm({ ...ledgerForm, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setLedgerModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Commit to Ledger</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title={`Inter-Warehouse Transfer — ${selectedProduct?.skuCode ?? ""}`}
      >
        <form onSubmit={handleTransferSubmit} className="space-y-4">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">From Warehouse</label>
              <Select
                value={transferForm.fromWarehouseId}
                onChange={(e) =>
                  setTransferForm({ ...transferForm, fromWarehouseId: e.target.value })
                }
              >
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.code} — {wh.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">To Warehouse</label>
              <Select
                value={transferForm.toWarehouseId}
                onChange={(e) =>
                  setTransferForm({ ...transferForm, toWarehouseId: e.target.value })
                }
              >
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.code} — {wh.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Quantity to Transfer</label>
            <Input
              type="number"
              min="1"
              required
              value={transferForm.quantity}
              onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Notes</label>
            <Input
              placeholder="Rebalancing stock"
              value={transferForm.notes}
              onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setTransferModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Execute Atomic Transfer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-zinc-500">Loading inventory...</div>}>
      <InventoryContent />
    </Suspense>
  );
}
