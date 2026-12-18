"use client";

import React, { useEffect, useState } from "react";
import { Badge, Card } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";
import { formatCurrency } from "@/lib/utils";

interface AnalyticsData {
  gmroi: number;
  inventoryTurnover: number;
  dioDays: number;
  annualCarryingCost: number;
  abcXyzMatrix: Record<string, number>;
  items: Array<{
    skuCode: string;
    productName: string;
    category: string;
    onHandQty: number;
    inventoryValue: number;
    revenue90d: number;
    abcClass: string;
    xyzClass: string;
    gmroi: number;
  }>;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    apiFetch<AnalyticsData>("/api/v1/enterprise/analytics")
      .then(setData)
      .catch(() => {});
  }, []);

  if (!data) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold text-white">Financial &amp; ABC/XYZ Analytics</h1>
        <Card className="p-8 text-center text-xs text-zinc-500">Loading analytics...</Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-white">
          Financial &amp; ABC/XYZ Inventory Analytics
        </h1>
        <p className="text-xs text-zinc-400">
          GMROI, inventory turnover, days of inventory outstanding (DIO), carrying cost, and Pareto SKU matrix
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-xs text-zinc-400">GMROI</div>
          <div className="mt-2 text-2xl font-bold text-cyan-400 tabular-nums">{data.gmroi}x</div>
          <p className="mt-1 text-[11px] text-zinc-500">Gross Margin Return on Investment</p>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-zinc-400">Inventory Turnover</div>
          <div className="mt-2 text-2xl font-bold text-white tabular-nums">{data.inventoryTurnover}x</div>
          <p className="mt-1 text-[11px] text-zinc-500">Annualized COGS / Avg Inventory</p>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-zinc-400">Days Inventory Outstanding</div>
          <div className="mt-2 text-2xl font-bold text-white tabular-nums">{data.dioDays}d</div>
          <p className="mt-1 text-[11px] text-zinc-500">365 / Inventory Turnover</p>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-zinc-400">Est. Annual Carrying Cost</div>
          <div className="mt-2 text-2xl font-bold text-amber-400 tabular-nums">
            {formatCurrency(Number(data.annualCarryingCost))}
          </div>
          <p className="mt-1 text-[11px] text-zinc-500">20% capital, storage &amp; risk baseline</p>
        </Card>
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">ABC / XYZ Classification Matrix</h2>
        <div className="grid grid-cols-3 gap-3 max-w-xl">
          {["A", "B", "C"].map((abc) =>
            ["X", "Y", "Z"].map((xyz) => {
              const key = `${abc}${xyz}`;
              const count = data.abcXyzMatrix[key] ?? 0;
              return (
                <div
                  key={key}
                  className="rounded-md border border-[#1f1f1f] bg-[#000000] p-3 flex items-center justify-between"
                >
                  <span className="font-mono text-xs font-semibold text-cyan-400">{key}</span>
                  <span className="font-mono text-lg font-bold text-white tabular-nums">{count}</span>
                </div>
              );
            })
          )}
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 border-b border-[#1f1f1f] bg-[#0a0a0a] text-zinc-400 uppercase">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">On Hand</th>
                <th className="px-4 py-3 text-right">Inv Value</th>
                <th className="px-4 py-3 text-right">90d Revenue</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3 text-right">GMROI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f1f]">
              {data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                    No SKU analytics available yet.
                  </td>
                </tr>
              ) : (
                data.items.map((item) => (
                  <tr key={item.skuCode} className="hover:bg-[#111111]">
                    <td className="px-4 py-3">
                      <span className="font-mono font-semibold text-cyan-400">{item.skuCode}</span>
                      <div className="text-zinc-400">{item.productName}</div>
                    </td>
                    <td className="px-4 py-3 text-zinc-300">{item.category}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-white">{item.onHandQty}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">
                      {formatCurrency(Number(item.inventoryValue))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">
                      {formatCurrency(Number(item.revenue90d))}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={item.abcClass === "A" ? "cyan" : "default"}>
                        {item.abcClass}{item.xyzClass}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-400">
                      {item.gmroi}x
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
