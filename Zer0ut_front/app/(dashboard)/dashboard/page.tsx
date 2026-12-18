"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  IndianRupee,
  QrCode,
  Receipt,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatCurrency, formatDateTime } from "@/lib/utils";

interface DashboardData {
  kpis: {
    activeSkusCount: number;
    totalSalesAmount: number;
    invoicesCount: number;
    averageOrderValue: number;
    openAlertsCount: number;
    lowStockAlertsCount: number;
    pendingPosCount: number;
  };
  dayWiseSales: Array<{ day: string; sales: number; orders: number }>;
  categoryWiseSales: Array<{ category: string; sales: number; units: number }>;
  recentLedger: Array<{
    id: string;
    type: string;
    quantityDelta: number;
    referenceType: string;
    referenceId: string;
    createdAt: string;
    skuCode: string;
    productName: string;
    warehouseCode: string;
    warehouseName: string;
    actorName: string | null;
  }>;
}

export default function DashboardPage() {
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Mobile Scanner quick widget state
  const [warehouses, setWarehouses] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [scanWh, setScanWh] = useState("");
  const [scanSku, setScanSku] = useState("");
  const [scanQty, setScanQty] = useState("1");
  const [scanType, setScanType] = useState<"STOCK_IN" | "SALE">("STOCK_IN");
  const [scanStatus, setScanStatus] = useState("");
  const [scanningSubmit, setScanningSubmit] = useState(false);

  const loadDashboard = useCallback(
    async (showToast = false) => {
      setLoading(true);
      setLoadError("");
      try {
        const [summary, whList] = await Promise.all([
          apiFetch<DashboardData>("/api/v1/dashboard/summary"),
          apiFetch<Array<{ id: string; code: string; name: string }>>("/api/v1/warehouses").catch(() => []),
        ]);
        setData(summary);
        setWarehouses(whList);
        if (whList.length > 0 && !scanWh) {
          setScanWh(whList[0].code);
        }
        if (showToast) {
          toast({ title: "Overview synced", variant: "success" });
        }
      } catch (err) {
        const msg = err instanceof ApiClientError ? err.message : "Failed to reach backend";
        setData(null);
        setLoadError(msg);
        if (showToast) {
          toast({ title: "Failed to sync dashboard", description: msg, variant: "error" });
        }
      } finally {
        setLoading(false);
      }
    },
    [toast, scanWh]
  );

  useEffect(() => {
    queueMicrotask(() => {
      void loadDashboard(false);
    });
  }, [loadDashboard]);

  async function handleQuickScan(e: React.FormEvent) {
    e.preventDefault();
    if (!scanSku.trim() || !scanWh) return;
    setScanningSubmit(true);
    try {
      const delta = scanType === "STOCK_IN" ? Math.abs(Number(scanQty)) : -Math.abs(Number(scanQty));
      await apiFetch("/api/v1/ledger/events", {
        method: "POST",
        body: JSON.stringify({
          skuCode: scanSku.trim().toUpperCase(),
          warehouseCode: scanWh,
          type: scanType,
          quantityDelta: delta,
          referenceType: "OVERVIEW_SCANNER",
          notes: "Quick scan from Overview",
        }),
      });
      const statusText = `${scanType} ${delta > 0 ? `+${delta}` : delta} ${scanSku.toUpperCase()} @ ${scanWh}`;
      setScanStatus(statusText);
      toast({ title: "Scan recorded", description: statusText, variant: "success" });
      setScanSku("");
      setScanQty("1");
      await loadDashboard(false);
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Scan failed";
      toast({ title: "Quick scan failed", description: msg, variant: "error" });
    } finally {
      setScanningSubmit(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 rounded-md bg-[#0a0a0a] border border-[#1f1f1f]" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 rounded-lg bg-[#0a0a0a] border border-[#1f1f1f]" />
          ))}
        </div>
        <div className="h-80 rounded-lg bg-[#0a0a0a] border border-[#1f1f1f]" />
      </div>
    );
  }

  if (!data) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="text-sm font-medium text-white">Unable to load overview</p>
        <p className="text-xs text-zinc-400">{loadError || "Backend service unavailable"}</p>
        <Button size="sm" onClick={() => loadDashboard(true)}>
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </Button>
      </Card>
    );
  }

  const kpis = data.kpis ?? ({} as DashboardData["kpis"]);
  const dayWiseSales = data.dayWiseSales ?? [];
  const categoryWiseSales = data.categoryWiseSales ?? [];
  const recentLedger = data.recentLedger ?? [];

  const kpiCards = [
    {
      label: "Total Sales",
      value: formatCurrency(Number(kpis.totalSalesAmount ?? 0)),
      sub: `${Number(kpis.activeSkusCount ?? 0).toLocaleString("en-IN")} active SKUs`,
      icon: IndianRupee,
      accent: "text-cyan-400",
    },
    {
      label: "Orders / Invoices",
      value: Number(kpis.invoicesCount ?? 0).toLocaleString("en-IN"),
      sub: "Completed bills",
      icon: Receipt,
      accent: "text-blue-400",
    },
    {
      label: "Avg Order Value",
      value: formatCurrency(Number(kpis.averageOrderValue ?? 0)),
      sub: "Per invoice",
      icon: TrendingUp,
      accent: "text-emerald-400",
    },
    {
      label: "Open Alerts",
      value: Number(kpis.openAlertsCount ?? 0).toLocaleString("en-IN"),
      sub: `${Number(kpis.lowStockAlertsCount ?? 0)} low-stock`,
      icon: AlertTriangle,
      accent: (kpis.openAlertsCount ?? 0) > 0 ? "text-amber-400" : "text-emerald-400",
    },
    {
      label: "Pending Draft POs",
      value: Number(kpis.pendingPosCount ?? 0).toLocaleString("en-IN"),
      sub: "Awaiting approval",
      icon: ShoppingCart,
      accent: (kpis.pendingPosCount ?? 0) > 0 ? "text-cyan-400" : "text-zinc-400",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">Overview</h1>
          <p className="text-xs text-zinc-400">
            Real-time sales velocity, category revenue, and warehouse operations
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => loadDashboard(true)}>
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </Button>
          <Link href="/invoices">
            <Button size="sm">Start Billing</Button>
          </Link>
        </div>
      </div>

      {/* Sales-First KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label} className="p-4 hover:border-[#262626] transition-colors">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-400">{card.label}</span>
                <Icon className={`h-4 w-4 ${card.accent}`} />
              </div>
              <div className="mt-2.5 text-2xl font-bold text-white tabular-nums">
                {card.value}
              </div>
              <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">{card.sub}</p>
            </Card>
          );
        })}
      </div>

      {/* Day-Wise Sales & Category-Wise Sales Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Day-Wise Sales (₹)</h2>
              <p className="text-xs text-zinc-500">Last 30 days of billed revenue</p>
            </div>
            <Link href="/invoices" className="text-xs text-cyan-400 hover:text-cyan-300">
              Invoices →
            </Link>
          </div>
          <div className="h-64 w-full">
            {dayWiseSales.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center border border-dashed border-[#262626] rounded-md p-6">
                <p className="text-xs text-zinc-400">No invoices billed yet.</p>
                <Link href="/invoices" className="mt-2 text-xs font-medium text-cyan-400 hover:text-cyan-300">
                  Create your first invoice →
                </Link>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dayWiseSales} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" />
                  <XAxis dataKey="day" stroke="#71717a" fontSize={11} />
                  <YAxis stroke="#71717a" fontSize={11} />
                  <Tooltip
                    formatter={(val: unknown) => formatCurrency(Number(val ?? 0))}
                    contentStyle={{
                      backgroundColor: "#0a0a0a",
                      borderColor: "#262626",
                      borderRadius: "6px",
                      color: "#fafafa",
                      fontSize: "12px",
                    }}
                  />
                  <Area type="monotone" dataKey="sales" name="Sales (₹)" stroke="#06b6d4" fill="#06b6d4" fillOpacity={0.18} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Category-Wise Sales (₹)</h2>
              <p className="text-xs text-zinc-500">Revenue breakdown by product category</p>
            </div>
            <Link href="/inventory" className="text-xs text-cyan-400 hover:text-cyan-300">
              Catalog →
            </Link>
          </div>
          <div className="h-64 w-full">
            {categoryWiseSales.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center border border-dashed border-[#262626] rounded-md p-6">
                <p className="text-xs text-zinc-400">No category sales recorded yet.</p>
                <Link href="/invoices" className="mt-2 text-xs font-medium text-cyan-400 hover:text-cyan-300">
                  Start Billing →
                </Link>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryWiseSales} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" />
                  <XAxis dataKey="category" stroke="#71717a" fontSize={11} />
                  <YAxis stroke="#71717a" fontSize={11} />
                  <Tooltip
                    formatter={(val: unknown) => formatCurrency(Number(val ?? 0))}
                    contentStyle={{
                      backgroundColor: "#0a0a0a",
                      borderColor: "#262626",
                      borderRadius: "6px",
                      color: "#fafafa",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="sales" name="Category Sales (₹)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Mobile Scanner Widget + Recent Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">Mobile Scanner</h2>
            </div>
            <Link href="/warehouse/scan" className="text-xs text-cyan-400 hover:text-cyan-300">
              Full Camera View →
            </Link>
          </div>
          <p className="text-xs text-zinc-500">
            Quick barcode/SKU lookup for instant stock-in or counter sale
          </p>

          <form onSubmit={handleQuickScan} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Select value={scanWh} onChange={(e) => setScanWh(e.target.value)}>
                {warehouses.length === 0 ? (
                  <option value="">No warehouse</option>
                ) : (
                  warehouses.map((w) => (
                    <option key={w.id} value={w.code}>
                      {w.code}
                    </option>
                  ))
                )}
              </Select>
              <Select
                value={scanType}
                onChange={(e) => setScanType(e.target.value as "STOCK_IN" | "SALE")}
              >
                <option value="STOCK_IN">Stock-In (+)</option>
                <option value="SALE">Sale / Pick (-)</option>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Input
                className="col-span-2 font-mono"
                placeholder="Scan or type SKU..."
                value={scanSku}
                onChange={(e) => setScanSku(e.target.value)}
                required
              />
              <Input
                type="number"
                min="1"
                className="font-mono"
                value={scanQty}
                onChange={(e) => setScanQty(e.target.value)}
                required
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" size="sm" className="flex-1" disabled={scanningSubmit || !scanWh}>
                {scanningSubmit ? "Recording..." : "Commit Scan"}
              </Button>
              <Link href="/warehouse/scan">
                <Button type="button" size="sm" variant="secondary">
                  <QrCode className="h-3.5 w-3.5" />
                  Camera
                </Button>
              </Link>
            </div>
          </form>

          {scanStatus && (
            <div className="rounded-md border border-[#1f1f1f] bg-[#000000] px-3 py-2 text-[11px] font-mono text-emerald-400">
              Last scan: {scanStatus}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-2 p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white">Recent Ledger Activity</h2>
            <Link href="/ledger" className="text-xs text-cyan-400 hover:text-cyan-300">
              Full log →
            </Link>
          </div>
          <div className="space-y-2.5 flex-1 overflow-y-auto">
            {recentLedger.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-center border border-dashed border-[#262626] rounded-md p-4">
                <p className="text-xs text-zinc-500">No ledger events recorded yet.</p>
                <Link href="/inventory" className="mt-2 text-xs font-medium text-cyan-400 hover:text-cyan-300">
                  Record stock-in →
                </Link>
              </div>
            ) : (
              recentLedger.map((entry) => {
                const isPositive = entry.quantityDelta > 0;
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3 rounded-md border border-[#1f1f1f] bg-[#000000] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-cyan-400">
                          {entry.skuCode}
                        </span>
                        <Badge variant="default">{entry.type}</Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-500 truncate">
                        {entry.warehouseCode} • {formatDateTime(entry.createdAt)}
                      </p>
                    </div>
                    <div
                      className={`flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                        isPositive ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {isPositive ? (
                        <ArrowDownLeft className="h-3.5 w-3.5" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      )}
                      {isPositive ? `+${entry.quantityDelta}` : entry.quantityDelta}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
