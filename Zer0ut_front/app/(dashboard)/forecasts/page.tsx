"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, Sparkles, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Button, Card } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatCurrency, formatDateTime } from "@/lib/utils";

interface ForecastProjection {
  id: string;
  productId: string;
  skuCode: string;
  productName: string;
  warehouseCode: string;
  forecastDate: string;
  worstCaseQty: number;
  expectedQty: number;
  bestCaseQty: number;
  dynamicReorderPoint: number;
  safetyStockQty: number;
  leadTimeMeanDays: number;
}

interface ForecastRun {
  id: string;
  status: string;
  modelVersion: string;
  horizonDays: number;
  mape: number | null;
  startedAt: string;
  completedAt: string | null;
}

interface ForecastInsight {
  productId: string;
  skuCode: string;
  productName: string;
  warehouseCode: string;
  availableQty: number;
  avgDailyExpected: number;
  daysOfCover: number | null;
  stockoutRisk: "CRITICAL" | "WARNING" | "HEALTHY";
  recommendedOrderQty: number;
  estimatedReorderCost: number;
  trendPct: number;
  trendLabel: "ACCELERATING" | "SLOWING" | "STEADY";
  seasonalWindow: string;
  daysSinceLastSale: number | null;
  tiedUpCapital: number;
  isDeadOrSlow: boolean;
  recommendedAction: string;
}

interface InsightSummary {
  stockoutRiskCount: number;
  acceleratingCount: number;
  deadStockCount: number;
  deadStockCapital: number;
}

export default function ForecastsPage() {
  const { toast } = useToast();
  const [latestRun, setLatestRun] = useState<ForecastRun | null>(null);
  const [projections, setProjections] = useState<ForecastProjection[]>([]);
  const [insights, setInsights] = useState<ForecastInsight[]>([]);
  const [insightSummary, setInsightSummary] = useState<InsightSummary>({
    stockoutRiskCount: 0,
    acceleratingCount: 0,
    deadStockCount: 0,
    deadStockCapital: 0,
  });
  const [running, setRunning] = useState(false);
  const [retraining, setRetraining] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{
        latestRun: ForecastRun | null;
        projections: ForecastProjection[];
        insights?: ForecastInsight[];
        insightSummary?: InsightSummary;
      }>("/api/v1/forecasts");
      setLatestRun(data.latestRun ?? null);
      setProjections(data.projections ?? []);
      setInsights(data.insights ?? []);
      if (data.insightSummary) {
        setInsightSummary(data.insightSummary);
      }
    } catch {
      setProjections([]);
      setInsights([]);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  async function handleRunForecast() {
    setRunning(true);
    try {
      await apiFetch("/api/v1/forecasts/run", {
        method: "POST",
        body: JSON.stringify({ horizonDays: 14 }),
      });
      toast({
        title: "AI forecast run completed",
        description: "Updated dynamic reorder points and 14-day demand bands",
        variant: "success",
      });
      await load();
    } catch (err) {
      toast({
        title: "Forecast run failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setRunning(false);
    }
  }

  async function handleRetrain() {
    setRetraining(true);
    try {
      const res = await apiFetch<{ active_model_version: string; status: string }>(
        "/api/v1/forecasts/retrain",
        { method: "POST" }
      );
      toast({
        title: `Model ${res.status.toLowerCase()}`,
        description: `Active model: ${res.active_model_version}`,
        variant: "info",
      });
    } catch (err) {
      toast({
        title: "Retrain failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setRetraining(false);
    }
  }

  // Aggregate daily chart series across projections
  const chartData = Object.values(
    projections.reduce<
      Record<string, { date: string; worst: number; expected: number; best: number }>
    >((acc, p) => {
      if (!acc[p.forecastDate]) {
        acc[p.forecastDate] = { date: p.forecastDate, worst: 0, expected: 0, best: 0 };
      }
      acc[p.forecastDate].worst = Math.round((acc[p.forecastDate].worst + Number(p.worstCaseQty)) * 100) / 100;
      acc[p.forecastDate].expected = Math.round((acc[p.forecastDate].expected + Number(p.expectedQty)) * 100) / 100;
      acc[p.forecastDate].best = Math.round((acc[p.forecastDate].best + Number(p.bestCaseQty)) * 100) / 100;
      return acc;
    }, {})
  );

  // Deduplicate SKU-warehouse summary rows for dynamic ROP table
  const ropSummary = Array.from(
    new Map(
      projections.map((p) => [`${p.productId}:${p.warehouseCode}`, p])
    ).values()
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            AI Demand Forecasts &amp; Dynamic ROP
          </h1>
          <p className="text-xs text-zinc-400">
            Seasonal demand projections (Diwali/monsoon), P10/P50/P90 bands, and stochastic safety stock
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleRetrain} disabled={retraining}>
            <RefreshCw className={`h-3.5 w-3.5 ${retraining ? "animate-spin" : ""}`} />
            Retrain Model
          </Button>
          <Button size="sm" onClick={handleRunForecast} disabled={running}>
            <Sparkles className="h-3.5 w-3.5" />
            {running ? "Running..." : "Run Forecast"}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="text-xs text-zinc-400">Active Model Version</div>
          <div className="mt-2 font-mono text-sm font-semibold text-cyan-400">
            {latestRun?.modelVersion ?? "Not run yet"}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">
            {latestRun?.completedAt ? `Last run ${formatDateTime(latestRun.completedAt)}` : "Run forecast to generate"}
          </p>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-zinc-400">Forecast Accuracy (MAPE)</div>
          <div className="mt-2 text-2xl font-bold text-white tabular-nums">
            {latestRun?.mape != null ? `${latestRun.mape}%` : "—"}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">Computed against actual ledger sales</p>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-zinc-400">SKU-Warehouse Pairs Projected</div>
          <div className="mt-2 text-2xl font-bold text-white tabular-nums">
            {ropSummary.length}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">14-day rolling horizon</p>
        </Card>
      </div>

      {/* Actionable Business Insights Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Stockout Risk SKUs</span>
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-400 tabular-nums">
            {insightSummary.stockoutRiskCount}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">Runway below lead-time safety buffer</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Accelerating Demand</span>
            <TrendingUp className="h-3.5 w-3.5 text-cyan-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-cyan-400 tabular-nums">
            {insightSummary.acceleratingCount}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">SKUs growing ≥12% vs prior 7 days</p>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-zinc-400">Dead / Slow Capital Tied Up</div>
          <div className="mt-2 text-2xl font-bold text-white tabular-nums">
            {formatCurrency(Number(insightSummary.deadStockCapital ?? 0))}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            {insightSummary.deadStockCount} slow-moving SKU(s) to discount or bundle
          </p>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-white">
            Aggregate Demand Band (Worst / Expected / Best)
          </h2>
          <Badge variant="cyan">P10 – P90</Badge>
        </div>
        <div className="h-72 w-full">
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center border border-dashed border-[#262626] rounded-md text-xs text-zinc-500">
              No forecast projections yet. Click &quot;Run Forecast&quot; to compute demand bands.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" />
                <XAxis dataKey="date" stroke="#71717a" fontSize={11} />
                <YAxis stroke="#71717a" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0a0a0a",
                    borderColor: "#262626",
                    borderRadius: "6px",
                    color: "#fafafa",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="best" name="Best Case (P90)" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.08} />
                <Area type="monotone" dataKey="expected" name="Expected (P50)" stroke="#06b6d4" fill="#06b6d4" fillOpacity={0.18} />
                <Area type="monotone" dataKey="worst" name="Worst Case (P10)" stroke="#71717a" fill="#71717a" fillOpacity={0.06} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-[#1f1f1f] bg-[#0a0a0a] text-xs uppercase text-zinc-400">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3 text-right">Lead Time</th>
                <th className="px-4 py-3 text-right">Safety Stock</th>
                <th className="px-4 py-3 text-right">Dynamic ROP</th>
                <th className="px-4 py-3 text-right">Next-Day Expected</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f1f]">
              {ropSummary.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-zinc-500">
                    No dynamic reorder points calculated yet.
                  </td>
                </tr>
              ) : (
                ropSummary.map((row) => (
                  <tr key={`${row.productId}:${row.warehouseCode}`} className="hover:bg-[#111111]">
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs font-semibold text-cyan-400">
                        {row.skuCode}
                      </span>
                      <div className="text-xs text-zinc-400">{row.productName}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-300">
                      {row.warehouseCode}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-300 tabular-nums">
                      {row.leadTimeMeanDays}d
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-300 tabular-nums">
                      {row.safetyStockQty}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-cyan-400 tabular-nums">
                      {row.dynamicReorderPoint}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-white tabular-nums">
                      {row.expectedQty}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Actionable Business Insights Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-[#1f1f1f] px-4 py-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Actionable Business Insights</h2>
            <p className="text-[11px] text-zinc-400">
              Stockout runway, 7-day demand shift, and slow-moving capital recommendations
            </p>
          </div>
          {insights[0]?.seasonalWindow && (
            <Badge variant="cyan">{insights[0].seasonalWindow}</Badge>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1f1f1f] bg-[#0a0a0a] text-zinc-400 uppercase">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3 text-right">Available / Runway</th>
                <th className="px-4 py-3 text-right">Trend (7d)</th>
                <th className="px-4 py-3 text-right">Tied-Up Capital</th>
                <th className="px-4 py-3 text-right">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f1f]">
              {insights.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                    Run a forecast to generate stockout runway, trend, and capital insights.
                  </td>
                </tr>
              ) : (
                insights.map((ins) => (
                  <tr key={`ins-${ins.productId}:${ins.warehouseCode}`} className="hover:bg-[#111111]">
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold text-cyan-400">{ins.skuCode}</span>
                      <div className="text-zinc-400">{ins.productName}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-300">{ins.warehouseCode}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <div className="text-white">{ins.availableQty} units</div>
                      <div className="text-[11px] text-zinc-400">
                        {ins.daysOfCover !== null ? `${ins.daysOfCover}d cover` : "No active velocity"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      <Badge
                        variant={
                          ins.trendLabel === "ACCELERATING"
                            ? "cyan"
                            : ins.trendLabel === "SLOWING"
                            ? "warning"
                            : "default"
                        }
                      >
                        {ins.trendLabel} ({Number(ins.trendPct) >= 0 ? "+" : ""}{ins.trendPct}%)
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-200">
                      {formatCurrency(Number(ins.tiedUpCapital))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-col items-end gap-0.5">
                        <Badge
                          variant={
                            ins.stockoutRisk === "CRITICAL"
                              ? "danger"
                              : ins.stockoutRisk === "WARNING" || ins.isDeadOrSlow
                              ? "warning"
                              : "success"
                          }
                        >
                          {ins.recommendedAction}
                        </Badge>
                        {ins.recommendedOrderQty > 0 && (
                          <span className="text-[11px] text-zinc-400 tabular-nums">
                            Order {ins.recommendedOrderQty} ({formatCurrency(Number(ins.estimatedReorderCost))})
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
