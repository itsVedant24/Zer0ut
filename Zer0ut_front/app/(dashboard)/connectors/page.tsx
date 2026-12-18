"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { Badge, Button, Card, Input, Modal, Select } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatDateTime } from "@/lib/utils";

interface ConnectorItem {
  id: string;
  type: "SHOPIFY" | "WOOCOMMERCE" | "TALLY" | "ZOHO" | "SAP" | "NETSUITE" | "POS_WEBHOOK";
  name: string;
  status: string;
  maskedCredentials: string;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
}

interface DlqItem {
  id: string;
  jobType: string;
  payloadJson: string;
  errorMessage: string;
  retryCount: number;
  maxRetries: number;
  status: string;
  createdAt: string;
}

export default function ConnectorsPage() {
  const { toast } = useToast();
  const [connectors, setConnectors] = useState<ConnectorItem[]>([]);
  const [dlq, setDlq] = useState<DlqItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    type: "SHOPIFY",
    name: "",
    credentials: "",
    configJson: "{}",
  });

  const load = useCallback(async () => {
    const [cData, dData] = await Promise.all([
      apiFetch<ConnectorItem[]>("/api/v1/connectors").catch(() => []),
      apiFetch<DlqItem[]>("/api/v1/dlq").catch(() => []),
    ]);
    setConnectors(cData);
    setDlq(dData);
  }, []);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/connectors", {
        method: "POST",
        body: JSON.stringify(form),
      });
      toast({ title: "Connector added", description: form.name, variant: "success" });
      setModalOpen(false);
      setForm({ type: "SHOPIFY", name: "", credentials: "", configJson: "{}" });
      load();
    } catch (err) {
      toast({
        title: "Failed to add connector",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  async function handleSync(id: string, name: string) {
    try {
      await apiFetch(`/api/v1/connectors/${id}/sync`, { method: "POST" });
      toast({ title: `${name} synced`, variant: "success" });
      load();
    } catch (err) {
      toast({
        title: "Sync failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  async function handleReplay(id: string) {
    await apiFetch(`/api/v1/dlq/${id}/replay`, { method: "POST" });
    toast({ title: "DLQ event replayed", variant: "info" });
    load();
  }

  async function handleDiscard(id: string) {
    await apiFetch(`/api/v1/dlq/${id}/discard`, { method: "POST" });
    toast({ title: "DLQ event discarded", variant: "warning" });
    load();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            Sales Connectors &amp; Dead-Letter Queue
          </h1>
          <p className="text-xs text-zinc-400">
            Sync Shopify, WooCommerce, Tally, Zoho, or POS webhooks into the append-only ledger
          </p>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          Add Connector
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {connectors.length === 0 ? (
          <Card className="md:col-span-3 p-8 text-center text-xs text-zinc-500">
            No connectors configured yet. Add Shopify, WooCommerce, Tally, or Zoho to sync orders automatically.
          </Card>
        ) : (
          connectors.map((c) => (
            <Card key={c.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <Badge variant="cyan">{c.type}</Badge>
                  <h3 className="mt-2 text-sm font-semibold text-white">{c.name}</h3>
                  <p className="text-[11px] font-mono text-zinc-500 mt-0.5">
                    Key: {c.maskedCredentials || "None"}
                  </p>
                </div>
                <Badge variant={c.status === "ACTIVE" ? "success" : "danger"}>
                  {c.status}
                </Badge>
              </div>
              <div className="flex items-center justify-between border-t border-[#1f1f1f] pt-3">
                <span className="text-[11px] text-zinc-500">
                  {c.lastSyncAt ? `Synced ${formatDateTime(c.lastSyncAt)}` : "Never synced"}
                </span>
                <Button size="sm" variant="secondary" onClick={() => handleSync(c.id, c.name)}>
                  <RefreshCw className="h-3 w-3" />
                  Sync
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>

      <Card className="p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-white">Dead-Letter Queue (Failed Jobs)</h2>
          <p className="text-xs text-zinc-500">
            Inspect failed webhook ingestions or alert dispatches and replay them safely
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1f1f1f] text-zinc-400 uppercase">
              <tr>
                <th className="py-2 pr-3">Job Type</th>
                <th className="py-2 pr-3">Error</th>
                <th className="py-2 pr-3">Retries</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f1f]">
              {dlq.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-zinc-500">
                    Queue is clean — zero failed jobs.
                  </td>
                </tr>
              ) : (
                dlq.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 pr-3 font-mono text-cyan-400">{d.jobType}</td>
                    <td className="py-2.5 pr-3 text-rose-300 max-w-xs truncate">{d.errorMessage}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-zinc-300">
                      {d.retryCount}/{d.maxRetries}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={d.status === "REPLAYED" ? "success" : "warning"}>
                        {d.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => handleReplay(d.id)}>
                          <RotateCcw className="h-3 w-3" />
                          Replay
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDiscard(d.id)}>
                          <Trash2 className="h-3 w-3 text-rose-400" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Channel / ERP Connector">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Channel Type</label>
            <Select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              <option value="SHOPIFY">Shopify</option>
              <option value="WOOCOMMERCE">WooCommerce</option>
              <option value="TALLY">Tally Prime</option>
              <option value="ZOHO">Zoho Inventory / Books</option>
              <option value="SAP">SAP S/4HANA / Business One</option>
              <option value="NETSUITE">Oracle NetSuite ERP</option>
              <option value="POS_WEBHOOK">Generic POS Webhook</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Display Name</label>
            <Input
              required
              placeholder="India D2C Shopify Store"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">API Token / Webhook Secret</label>
            <Input
              type="password"
              placeholder="shpat_..."
              value={form.credentials}
              onChange={(e) => setForm({ ...form, credentials: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Connector</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
