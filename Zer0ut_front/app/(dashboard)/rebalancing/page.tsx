"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, Play, RefreshCw } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatCurrency } from "@/lib/utils";

interface RebalanceItem {
  id: string;
  skuCode: string;
  productName: string;
  sourceWarehouseCode: string;
  targetWarehouseCode: string;
  recommendedQty: number;
  estimatedTransferCost: number;
  transitDays: number;
  reason: string;
  status: string;
}

interface SimulationRun {
  id: string;
  name: string;
  leadTimeDeltaDays: number;
  demandMultiplier: number;
  affectedSkusCount: number;
  projectedStockoutValue: number;
  workingCapitalDelta: number;
  createdAt: string;
}

export default function RebalancingAndSimulatorPage() {
  const { toast } = useToast();
  const [recommendations, setRecommendations] = useState<RebalanceItem[]>([]);
  const [simulations, setSimulations] = useState<SimulationRun[]>([]);
  const [evaluating, setEvaluating] = useState(false);
  const [simulating, setSimulating] = useState(false);

  const [simName, setSimName] = useState("Diwali +30% & +14d Supplier Delay");
  const [leadTimeDelta, setLeadTimeDelta] = useState("14");
  const [demandMult, setDemandMult] = useState("1.30");

  const load = useCallback(async () => {
    const [rebData, simData] = await Promise.all([
      apiFetch<RebalanceItem[]>("/api/v1/enterprise/rebalancing?status=PENDING").catch(() => []),
      apiFetch<SimulationRun[]>("/api/v1/enterprise/simulations").catch(() => []),
    ]);
    setRecommendations(rebData);
    setSimulations(simData);
  }, []);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  async function handleEvaluate() {
    setEvaluating(true);
    try {
      const res = await apiFetch<{ createdCount: number }>(
        "/api/v1/enterprise/rebalancing/evaluate",
        { method: "POST" }
      );
      toast({
        title: `Rebalancing scan complete`,
        description: `${res.createdCount} transfer recommendation(s) found`,
        variant: "info",
      });
      await load();
    } finally {
      setEvaluating(false);
    }
  }

  async function handleExecute(id: string, skuCode: string) {
    try {
      await apiFetch(`/api/v1/enterprise/rebalancing/${id}/execute`, { method: "POST" });
      toast({
        title: `Rebalance executed for ${skuCode}`,
        description: "Atomic TRANSFER_OUT + TRANSFER_IN recorded in ledger",
        variant: "success",
      });
      await load();
    } catch (err) {
      toast({
        title: "Transfer execution failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  async function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    setSimulating(true);
    try {
      const run = await apiFetch<SimulationRun>("/api/v1/enterprise/simulations", {
        method: "POST",
        body: JSON.stringify({
          name: simName,
          leadTimeDeltaDays: Number(leadTimeDelta),
          demandMultiplier: Number(demandMult),
        }),
      });
      toast({
        title: "What-If simulation completed",
        description: `${run.affectedSkusCount} SKU-warehouse pairs impacted`,
        variant: run.affectedSkusCount > 0 ? "warning" : "success",
      });
      await load();
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            Multi-Warehouse Rebalancing &amp; What-If Simulator
          </h1>
          <p className="text-xs text-zinc-400">
            Transfer surplus stock before issuing new POs, and stress-test supply chain shocks non-destructively
          </p>
        </div>
        <Button size="sm" onClick={handleEvaluate} disabled={evaluating}>
          <RefreshCw className={`h-3.5 w-3.5 ${evaluating ? "animate-spin" : ""}`} />
          Evaluate Rebalancing
        </Button>
      </div>

      {/* Rebalancing Recommendations */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Inter-Warehouse Transfer Recommendations</h2>
        {recommendations.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4 text-center border border-dashed border-[#262626] rounded-md">
            No pending rebalancing transfers. Click &quot;Evaluate Rebalancing&quot; to scan surplus vs. shortage warehouses.
          </p>
        ) : (
          <div className="divide-y divide-[#1f1f1f]">
            {recommendations.map((r) => (
              <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-cyan-400">{r.skuCode}</span>
                    <Badge variant="default">{r.sourceWarehouseCode}</Badge>
                    <ArrowRight className="h-3 w-3 text-zinc-500" />
                    <Badge variant="cyan">{r.targetWarehouseCode}</Badge>
                    <span className="font-mono font-semibold text-white tabular-nums">
                      {r.recommendedQty} units
                    </span>
                    <span className="text-zinc-500 tabular-nums">
                      • Est. {formatCurrency(Number(r.estimatedTransferCost))} • {r.transitDays}d transit
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">{r.reason}</p>
                </div>
                <Button size="sm" onClick={() => handleExecute(r.id, r.skuCode)}>
                  Execute Transfer
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* What-If S&OP Simulator */}
      <Card className="p-5 space-y-5">
        <div>
          <h2 className="text-sm font-semibold text-white">Non-Destructive S&amp;OP Scenario Simulator</h2>
          <p className="text-xs text-zinc-500">
            Simulate supplier lead-time delays and festive demand surges without mutating live inventory
          </p>
        </div>

        <form onSubmit={handleSimulate} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Scenario Name</label>
            <Input value={simName} onChange={(e) => setSimName(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Lead-Time Delay (Days)</label>
            <Input type="number" value={leadTimeDelta} onChange={(e) => setLeadTimeDelta(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Demand Multiplier (e.g. 1.30)</label>
            <Input type="number" step="0.05" min="0.1" value={demandMult} onChange={(e) => setDemandMult(e.target.value)} required />
          </div>
          <Button type="submit" disabled={simulating}>
            <Play className="h-3.5 w-3.5" />
            {simulating ? "Simulating..." : "Run Simulation"}
          </Button>
        </form>

        {simulations.length > 0 && (
          <div className="overflow-x-auto border-t border-[#1f1f1f] pt-4">
            <table className="w-full text-left text-xs">
              <thead className="text-zinc-400 uppercase border-b border-[#1f1f1f]">
                <tr>
                  <th className="py-2 pr-3">Scenario</th>
                  <th className="py-2 pr-3 text-right">LT Delta</th>
                  <th className="py-2 pr-3 text-right">Demand Mult</th>
                  <th className="py-2 pr-3 text-right">Affected SKUs</th>
                  <th className="py-2 pr-3 text-right">Projected Stockout Value</th>
                  <th className="py-2 text-right">Working Capital Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1f1f1f]">
                {simulations.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3 font-medium text-white">{s.name}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-zinc-300">
                      +{s.leadTimeDeltaDays}d
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-cyan-400">
                      {s.demandMultiplier}x
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-amber-400">
                      {s.affectedSkusCount}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-rose-400">
                      {formatCurrency(Number(s.projectedStockoutValue))}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-zinc-200">
                      {formatCurrency(Number(s.workingCapitalDelta))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
