"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatDateTime } from "@/lib/utils";

interface AlertItem {
  id: string;
  type: "LOW_STOCK" | "EXPIRY_WARNING" | "DEAD_STOCK";
  severity: "INFO" | "WARNING" | "CRITICAL";
  message: string;
  status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
  createdAt: string;
  skuCode: string;
  productName: string;
  warehouseCode: string | null;
  warehouseName: string | null;
}

interface RoutingRule {
  id: string;
  channel: "EMAIL" | "SLACK" | "WHATSAPP" | "SMS";
  target: string;
  minSeverity: "INFO" | "WARNING" | "CRITICAL";
  enabled: boolean;
}

export default function AlertsPage() {
  const { toast } = useToast();
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [rules, setRules] = useState<RoutingRule[]>([]);
  const [ruleChannel, setRuleChannel] = useState("SLACK");
  const [ruleTarget, setRuleTarget] = useState("");
  const [ruleSeverity, setRuleSeverity] = useState("WARNING");
  const [statusFilter, setStatusFilter] = useState("OPEN");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [scanning, setScanning] = useState(false);

  const loadAlerts = useCallback(async () => {
    const params = new URLSearchParams({
      status: statusFilter,
      type: typeFilter,
    });
    const [data, routingData] = await Promise.all([
      apiFetch<AlertItem[]>(`/api/v1/alerts?${params}`).catch(() => []),
      apiFetch<RoutingRule[]>("/api/v1/alert-routing").catch(() => []),
    ]);
    setAlerts(data);
    setRules(routingData);
  }, [statusFilter, typeFilter]);

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleTarget.trim()) return;
    await apiFetch("/api/v1/alert-routing", {
      method: "POST",
      body: JSON.stringify({
        channel: ruleChannel,
        target: ruleTarget.trim(),
        minSeverity: ruleSeverity,
      }),
    });
    toast({ title: "Alert routing rule added", variant: "success" });
    setRuleTarget("");
    loadAlerts();
  }

  async function handleDeleteRule(id: string) {
    await apiFetch(`/api/v1/alert-routing/${id}`, { method: "DELETE" });
    toast({ title: "Routing rule removed", variant: "info" });
    loadAlerts();
  }

  useEffect(() => {
    queueMicrotask(() => { void loadAlerts(); });
  }, [loadAlerts]);

  async function handleScan() {
    setScanning(true);
    try {
      const res = await apiFetch<{ evaluatedCount: number }>("/api/v1/alerts/scan", { method: "POST" });
      toast({ title: "Alert scan complete", description: `Evaluated ${res.evaluatedCount} inventory balances`, variant: "info" });
      await loadAlerts();
    } finally {
      setScanning(false);
    }
  }

  async function updateStatus(id: string, status: "ACKNOWLEDGED" | "RESOLVED") {
    await apiFetch(`/api/v1/alerts/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    toast({ title: `Alert ${status.toLowerCase()}`, variant: "success" });
    loadAlerts();
  }

  const severityVariant = (sev: AlertItem["severity"]) => {
    if (sev === "CRITICAL") return "danger";
    if (sev === "WARNING") return "warning";
    return "cyan";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Rule-Based Alerts
          </h1>
          <p className="text-sm text-slate-400">
            Automated low-stock, expiry warning, and dead-stock evaluations
          </p>
        </div>
        <Button onClick={handleScan} disabled={scanning}>
          <RefreshCw className={`h-4 w-4 ${scanning ? "animate-spin" : ""}`} />
          {scanning ? "Scanning..." : "Run Alert Scan"}
        </Button>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="OPEN">Open</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="RESOLVED">Resolved</option>
            <option value="ALL">All Statuses</option>
          </Select>
          <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="ALL">All Types</option>
            <option value="LOW_STOCK">LOW_STOCK</option>
            <option value="EXPIRY_WARNING">EXPIRY_WARNING</option>
            <option value="DEAD_STOCK">DEAD_STOCK</option>
          </Select>
        </div>
      </Card>

      <div className="space-y-3">
        {alerts.length === 0 ? (
          <Card className="p-8 text-center text-sm text-slate-500">
            No alerts match the selected filters.
          </Card>
        ) : (
          alerts.map((a) => (
            <Card key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={severityVariant(a.severity)}>{a.severity}</Badge>
                  <Badge variant="default">{a.type}</Badge>
                  <span className="font-mono text-xs text-cyan-300">{a.skuCode}</span>
                  {a.warehouseCode && (
                    <span className="font-mono text-xs text-slate-400">
                      @{a.warehouseCode}
                    </span>
                  )}
                  <span className="text-xs text-slate-500">{formatDateTime(a.createdAt)}</span>
                </div>
                <p className="text-sm text-slate-200">{a.message}</p>
              </div>
              {a.status !== "RESOLVED" && (
                <div className="flex items-center gap-2 shrink-0">
                  {a.status === "OPEN" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => updateStatus(a.id, "ACKNOWLEDGED")}
                    >
                      Acknowledge
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => updateStatus(a.id, "RESOLVED")}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Resolve
                  </Button>
                </div>
              )}
            </Card>
          ))
        )}
      </div>

      <Card className="p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white">Multi-Channel Alert Routing</h2>
          <p className="text-xs text-zinc-500">
            Route low-stock, expiry, dead-stock, and sync alerts to Email, Slack, WhatsApp, or SMS
          </p>
        </div>

        <form onSubmit={handleAddRule} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <Select value={ruleChannel} onChange={(e) => setRuleChannel(e.target.value)}>
            <option value="SLACK">Slack Webhook</option>
            <option value="EMAIL">Email</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="SMS">SMS</option>
          </Select>
          <Input
            placeholder="ops@company.in or webhook URL"
            value={ruleTarget}
            onChange={(e) => setRuleTarget(e.target.value)}
            required
          />
          <Select value={ruleSeverity} onChange={(e) => setRuleSeverity(e.target.value)}>
            <option value="INFO">INFO+</option>
            <option value="WARNING">WARNING+</option>
            <option value="CRITICAL">CRITICAL only</option>
          </Select>
          <Button type="submit" size="sm">
            <Plus className="h-3.5 w-3.5" />
            Add Route
          </Button>
        </form>

        {rules.length > 0 && (
          <div className="divide-y divide-[#1f1f1f] border-t border-[#1f1f1f]">
            {rules.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <Badge variant="cyan">{r.channel}</Badge>
                  <span className="font-mono text-zinc-200">{r.target}</span>
                  <Badge variant="default">{r.minSeverity}+</Badge>
                </div>
                <Button size="sm" variant="ghost" onClick={() => handleDeleteRule(r.id)}>
                  <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
