"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, Input, Modal } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";

interface ScopedApiKey {
  id: string;
  name: string;
  prefix: string;
  scopes: string;
  rateLimitPerMin: number;
  revokedAt: string | null;
}

const ALL_SCOPES = [
  "inventory:read",
  "inventory:write",
  "ledger:write",
  "forecasts:read",
  "pos:write",
  "analytics:read",
  "audit:read",
];

export default function DeveloperPortalPage() {
  const { toast } = useToast();
  const [keys, setKeys] = useState<ScopedApiKey[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [rateLimit, setRateLimit] = useState("120");
  const [selectedScopes, setSelectedScopes] = useState<string[]>(["inventory:read", "ledger:write"]);
  const [rawKey, setRawKey] = useState("");

  const load = useCallback(async () => {
    const data = await apiFetch<ScopedApiKey[]>("/api/v1/api-keys").catch(() => []);
    setKeys(data);
  }, []);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  function toggleScope(scope: string) {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ rawKey: string }>("/api/v1/api-keys", {
        method: "POST",
        body: JSON.stringify({
          name,
          scopes: selectedScopes.join(","),
          rateLimitPerMin: Number(rateLimit),
        }),
      });
      setRawKey(res.rawKey);
      setModalOpen(false);
      setName("");
      toast({ title: "Scoped API key generated", variant: "success" });
      load();
    } catch (err) {
      toast({
        title: "Failed to create key",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  async function handleRevoke(id: string) {
    await apiFetch(`/api/v1/api-keys/${id}`, { method: "DELETE" });
    toast({ title: "API key revoked", variant: "warning" });
    load();
  }

  const curlExample = `curl -X POST https://api.zer0ut.in/api/v1/ledger/events \\
  -H "Authorization: Bearer <API_KEY>" \\
  -H "Content-Type: application/json" \\
  -d '{"skuCode":"SKU-100","warehouseCode":"WH-NYC","type":"SALE","quantityDelta":-2}'`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">
            Developer Portal &amp; Scoped REST API v1
          </h1>
          <p className="text-xs text-zinc-400">
            Granular API key scopes, sliding-window rate limits (429 + X-RateLimit-*), and ERP endpoints
          </p>
        </div>
        <Button size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-3.5 w-3.5" />
          Generate Scoped Key
        </Button>
      </div>

      {rawKey && (
        <Card className="p-4 border-cyan-500/40 space-y-2">
          <div className="text-xs font-semibold text-cyan-400">
            Copy your API key now — it is hashed with SHA-256 and never shown again:
          </div>
          <div className="flex items-center justify-between gap-2 rounded bg-[#000000] border border-[#1f1f1f] px-3 py-2 font-mono text-xs text-white">
            <span className="truncate">{rawKey}</span>
            <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(rawKey)}>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </Button>
          </div>
        </Card>
      )}

      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Active Scoped API Keys</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1f1f1f] text-zinc-400 uppercase">
              <tr>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Prefix</th>
                <th className="py-2 pr-3">Scopes</th>
                <th className="py-2 pr-3 text-right">Rate Limit</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f1f]">
              {keys.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-zinc-500">
                    No API keys generated yet.
                  </td>
                </tr>
              ) : (
                keys.map((k) => (
                  <tr key={k.id}>
                    <td className="py-2.5 pr-3 font-medium text-white flex items-center gap-2">
                      <KeyRound className="h-3.5 w-3.5 text-cyan-400" />
                      {k.name}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-zinc-300">{k.prefix}...</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-zinc-400 max-w-xs truncate">
                      {k.scopes}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-zinc-300">
                      {k.rateLimitPerMin}/min
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={k.revokedAt ? "danger" : "success"}>
                        {k.revokedAt ? "Revoked" : "Active"}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      {!k.revokedAt && (
                        <Button size="sm" variant="ghost" onClick={() => handleRevoke(k.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Quickstart cURL Example</h2>
          <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(curlExample)}>
            <Copy className="h-3 w-3" />
            Copy cURL
          </Button>
        </div>
        <pre className="rounded-md border border-[#1f1f1f] bg-[#000000] p-4 font-mono text-xs text-cyan-300 overflow-x-auto">
          {curlExample}
        </pre>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Generate Scoped API Key">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Key Name</label>
            <Input required placeholder="SAP S/4HANA Sync" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Rate Limit (Requests / Minute)</label>
            <Input type="number" min="10" max="5000" value={rateLimit} onChange={(e) => setRateLimit(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-2">Allowed Scopes</label>
            <div className="grid grid-cols-2 gap-2">
              {ALL_SCOPES.map((s) => (
                <label key={s} className="flex items-center gap-2 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={selectedScopes.includes(s)}
                    onChange={() => toggleScope(s)}
                  />
                  <span className="font-mono">{s}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Generate Key</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
