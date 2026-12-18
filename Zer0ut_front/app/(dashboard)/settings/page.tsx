"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Camera, Code2, Copy, GitCompareArrows, KeyRound, Plug, Plus, QrCode, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { Badge, Button, Card, Input, Modal, Select } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatDateTime } from "@/lib/utils";
import {
  BarcodeScannerSettings,
  DEFAULT_BARCODE_SETTINGS,
  getBarcodeSettings,
  saveBarcodeSettings,
} from "@/lib/barcode-settings";
import { ScanEvent, useBarcodeScanner } from "@/hooks/useBarcodeScanner";

interface Member {
  id: string;
  role: "ADMIN" | "WAREHOUSE_MANAGER" | "VIEWER";
  user: { id: string; name: string; email: string };
}

interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

export default function SettingsPage() {
  const { toast } = useToast();
  const [members, setMembers] = useState<Member[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [newRawKey, setNewRawKey] = useState("");
  const [keyName, setKeyName] = useState("");
  const [inviteForm, setInviteForm] = useState({
    name: "",
    email: "",
    role: "WAREHOUSE_MANAGER",
  });
  const [error, setError] = useState("");
  const [scannerCfg, setScannerCfg] = useState<BarcodeScannerSettings>(DEFAULT_BARCODE_SETTINGS);
  const [lastTestScan, setLastTestScan] = useState<ScanEvent | null>(null);
  const [manualTestCode, setManualTestCode] = useState("");

  useEffect(() => {
    setScannerCfg(getBarcodeSettings());
  }, []);

  const {
    videoRef: testVideoRef,
    cameraActive: testCameraActive,
    startCameraScan: startTestCamera,
    stopCameraScan: stopTestCamera,
    emitScan: emitTestScan,
  } = useBarcodeScanner({
    enabled: true,
    cooldownMs: scannerCfg.cooldownMs,
    onScan: (ev) => {
      setLastTestScan(ev);
      toast({
        title: `Test Scan (${ev.source}): ${ev.code}`,
        description: `Captured at ${new Date(ev.timestamp).toLocaleTimeString("en-IN")}`,
        variant: "success",
      });
    },
    onCameraError: (msg) => {
      toast({ title: "Camera test notice", description: msg, variant: "warning" });
    },
  });

  function updateScannerCfg(patch: Partial<BarcodeScannerSettings>) {
    setScannerCfg((prev) => {
      const next = { ...prev, ...patch };
      saveBarcodeSettings(next);
      return next;
    });
  }

  async function loadAll() {
    const [mData, kData] = await Promise.all([
      apiFetch<Member[]>("/api/v1/members").catch(() => []),
      apiFetch<ApiKeyItem[]>("/api/v1/api-keys").catch(() => []),
    ]);
    setMembers(mData);
    setApiKeys(kData);
  }

  useEffect(() => {
    queueMicrotask(() => { void loadAll(); });
  }, []);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/api/v1/members", {
        method: "POST",
        body: JSON.stringify(inviteForm),
      });
      setInviteOpen(false);
      setInviteForm({ name: "", email: "", role: "WAREHOUSE_MANAGER" });
      loadAll();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Failed to invite member");
    }
  }

  async function handleRoleChange(memberId: string, role: string) {
    await apiFetch(`/api/v1/members/${memberId}`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    });
    loadAll();
  }

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const data = await apiFetch<{ rawKey: string }>("/api/v1/api-keys", {
        method: "POST",
        body: JSON.stringify({ name: keyName }),
      });
      setNewRawKey(data.rawKey);
      setKeyName("");
      setKeyModalOpen(false);
      toast({ title: "API key generated", description: "Copy the key now — it will not be shown again", variant: "success" });
      loadAll();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Failed to create API key";
      setError(msg);
      toast({ title: "Failed to generate API key", description: msg, variant: "error" });
    }
  }

  async function handleRevokeKey(id: string) {
    await apiFetch(`/api/v1/api-keys/${id}`, { method: "DELETE" });
    toast({ title: "API key revoked", variant: "warning" });
    loadAll();
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          Settings &amp; Enterprise Administration
        </h1>
        <p className="text-sm text-slate-400">
          Manage organization RBAC, REST API keys, ERP connectors, analytics, and compliance
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Link href="/developer" className="rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] p-3.5 hover:border-cyan-500/40 transition-colors">
          <Code2 className="h-4 w-4 text-cyan-400 mb-2" />
          <div className="text-xs font-semibold text-white">Developer Portal</div>
          <div className="text-[11px] text-zinc-500 mt-0.5">Scoped keys &amp; rate limits</div>
        </Link>
        <Link href="/connectors" className="rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] p-3.5 hover:border-cyan-500/40 transition-colors">
          <Plug className="h-4 w-4 text-cyan-400 mb-2" />
          <div className="text-xs font-semibold text-white">Connectors &amp; DLQ</div>
          <div className="text-[11px] text-zinc-500 mt-0.5">SAP, NetSuite, Tally, Shopify</div>
        </Link>
        <Link href="/rebalancing" className="rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] p-3.5 hover:border-cyan-500/40 transition-colors">
          <GitCompareArrows className="h-4 w-4 text-cyan-400 mb-2" />
          <div className="text-xs font-semibold text-white">Rebalancing &amp; Sim</div>
          <div className="text-[11px] text-zinc-500 mt-0.5">Transfers &amp; S&amp;OP what-if</div>
        </Link>
        <Link href="/analytics" className="rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] p-3.5 hover:border-cyan-500/40 transition-colors">
          <BarChart3 className="h-4 w-4 text-cyan-400 mb-2" />
          <div className="text-xs font-semibold text-white">Analytics &amp; ABC/XYZ</div>
          <div className="text-[11px] text-zinc-500 mt-0.5">GMROI, DIO &amp; carrying cost</div>
        </Link>
        <Link href="/security" className="rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] p-3.5 hover:border-cyan-500/40 transition-colors">
          <ShieldCheck className="h-4 w-4 text-cyan-400 mb-2" />
          <div className="text-xs font-semibold text-white">SSO &amp; Compliance</div>
          <div className="text-[11px] text-zinc-500 mt-0.5">SAML/OIDC &amp; audit exports</div>
        </Link>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Team Members</h2>
            <p className="text-xs text-slate-400">Role-based access control per organization</p>
          </div>
          <Button size="sm" onClick={() => { setError(""); setInviteOpen(true); }}>
            <UserPlus className="h-3.5 w-3.5" />
            Invite Member
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-4 font-medium text-white">{m.user.name}</td>
                  <td className="py-2.5 pr-4 text-slate-400">{m.user.email}</td>
                  <td className="py-2.5">
                    <Select
                      className="max-w-[200px]"
                      value={m.role}
                      onChange={(e) => handleRoleChange(m.id, e.target.value)}
                    >
                      <option value="ADMIN">ADMIN</option>
                      <option value="WAREHOUSE_MANAGER">WAREHOUSE_MANAGER</option>
                      <option value="VIEWER">VIEWER</option>
                    </Select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">REST API v1 Keys</h2>
            <p className="text-xs text-slate-400">
              Authenticate external ERP/POS or Phase 2 AI services via{" "}
              <code className="text-cyan-300">Authorization: Bearer &lt;api_key&gt;</code>
            </p>
          </div>
          <Button size="sm" onClick={() => { setError(""); setKeyModalOpen(true); }}>
            <Plus className="h-3.5 w-3.5" />
            Generate API Key
          </Button>
        </div>

        {newRawKey && (
          <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-3 space-y-1.5">
            <div className="text-xs font-semibold text-cyan-300">
              Copy your new API key now — it will not be shown again:
            </div>
            <div className="flex items-center justify-between gap-2 font-mono text-xs text-white bg-[#090d16] rounded px-3 py-2">
              <span className="truncate">{newRawKey}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => navigator.clipboard.writeText(newRawKey)}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
              <tr>
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Prefix</th>
                <th className="py-2 pr-4">Created</th>
                <th className="py-2 pr-4">Last Used</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {apiKeys.map((k) => (
                <tr key={k.id}>
                  <td className="py-2.5 pr-4 font-medium text-white flex items-center gap-2">
                    <KeyRound className="h-3.5 w-3.5 text-cyan-400" />
                    {k.name}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-300">{k.prefix}...</td>
                  <td className="py-2.5 pr-4 text-xs text-slate-400">
                    {formatDateTime(k.createdAt)}
                  </td>
                  <td className="py-2.5 pr-4 text-xs text-slate-400">
                    {k.lastUsedAt ? formatDateTime(k.lastUsedAt) : "Never"}
                  </td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={k.revokedAt ? "danger" : "success"}>
                      {k.revokedAt ? "Revoked" : "Active"}
                    </Badge>
                  </td>
                  <td className="py-2.5 text-right">
                    {!k.revokedAt && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRevokeKey(k.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                        Revoke
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#090d16] p-3 font-mono text-xs text-slate-300 overflow-x-auto">
          <div># Example REST API v1 Endpoints:</div>
          <div className="text-cyan-300 mt-1">
            GET /api/v1/inventory &nbsp;|&nbsp; GET /api/v1/products &nbsp;|&nbsp; POST /api/v1/ledger/events &nbsp;|&nbsp; GET /api/v1/alerts
          </div>
        </div>
      </Card>

      {/* Barcode Devices & Multi-Device Scanner Settings */}
      <Card className="p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1f1f1f] pb-4">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-cyan-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">Barcode Devices</h2>
              <p className="text-xs text-zinc-400">
                Configure USB/Bluetooth HID burst detection, deduplication cooldown, and test camera or hardware scans
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {testCameraActive ? (
              <Button type="button" size="sm" variant="secondary" onClick={stopTestCamera}>
                Stop Camera Test
              </Button>
            ) : (
              <Button type="button" size="sm" variant="secondary" onClick={startTestCamera}>
                <Camera className="h-3.5 w-3.5 text-cyan-400" />
                Test Camera Scan
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3 rounded-md border border-[#1f1f1f] bg-[#000000] p-4 text-xs">
            <div>
              <label className="block text-zinc-400 mb-1.5">
                Scan Deduplication Cooldown (ms)
              </label>
              <Input
                type="number"
                min={50}
                max={5000}
                step={50}
                value={scannerCfg.cooldownMs}
                onChange={(e) =>
                  updateScannerCfg({ cooldownMs: Math.max(50, Number(e.target.value) || 300) })
                }
                className="tabular-nums"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Identical barcodes scanned within {scannerCfg.cooldownMs} ms are ignored.
              </p>
            </div>

            <label className="flex items-center gap-2.5 pt-1 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={scannerCfg.autoAddInBilling}
                onChange={(e) => updateScannerCfg({ autoAddInBilling: e.target.checked })}
                className="h-4 w-4 accent-cyan-500"
              />
              <span>Auto-add / increment item in Billing cart on scan</span>
            </label>
          </div>

          <div className="space-y-3 rounded-md border border-[#1f1f1f] bg-[#000000] p-4 text-xs">
            <div className="font-medium text-zinc-300">Live Scan Tester (HID / Camera / Manual)</div>
            {testCameraActive && (
              <video
                ref={testVideoRef}
                className="w-full h-36 rounded border border-[#262626] bg-black object-cover"
              />
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualTestCode.trim()) return;
                emitTestScan(manualTestCode, "MANUAL");
                setManualTestCode("");
              }}
              className="flex gap-2"
            >
              <Input
                placeholder="Scan with USB/BT gun anywhere or type test code..."
                value={manualTestCode}
                onChange={(e) => setManualTestCode(e.target.value)}
              />
              <Button type="submit" size="sm">Test</Button>
            </form>
            {lastTestScan ? (
              <div className="rounded border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-[11px] text-cyan-200 tabular-nums">
                Last Scan: <span className="font-mono font-semibold text-white">{lastTestScan.code}</span> • Source:{" "}
                <Badge variant="cyan">{lastTestScan.source}</Badge> •{" "}
                {new Date(lastTestScan.timestamp).toLocaleTimeString("en-IN")}
              </div>
            ) : (
              <p className="text-[11px] text-zinc-500">
                Click outside inputs and trigger a USB/Bluetooth scanner burst ending in Enter/Tab to test HID capture.
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[11px]">
          <div className="rounded-md border border-[#1f1f1f] bg-[#000000] p-3">
            <div className="font-semibold text-white mb-1">USB HID Scanner</div>
            <p className="text-zinc-400">Plug-and-play keyboard wedge mode with Enter/Tab suffix enabled.</p>
          </div>
          <div className="rounded-md border border-[#1f1f1f] bg-[#000000] p-3">
            <div className="font-semibold text-white mb-1">Bluetooth Scanner</div>
            <p className="text-zinc-400">Pair in HID Keyboard mode; rapid keystroke bursts are auto-detected.</p>
          </div>
          <div className="rounded-md border border-[#1f1f1f] bg-[#000000] p-3">
            <div className="font-semibold text-white mb-1">Camera / PWA</div>
            <p className="text-zinc-400">Uses native BarcodeDetector on Chrome/Android with rear camera.</p>
          </div>
          <div className="rounded-md border border-[#1f1f1f] bg-[#000000] p-3">
            <div className="font-semibold text-white mb-1">Android PDA</div>
            <p className="text-zinc-400">Enable DataWedge / ScanWedge keystroke output with Enter terminator.</p>
          </div>
        </div>
      </Card>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite Team Member">
        <form onSubmit={handleInvite} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs text-slate-400 mb-1">Full Name</label>
            <Input
              required
              value={inviteForm.name}
              onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Work Email</label>
            <Input
              type="email"
              required
              value={inviteForm.email}
              onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Role</label>
            <Select
              value={inviteForm.role}
              onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}
            >
              <option value="ADMIN">ADMIN</option>
              <option value="WAREHOUSE_MANAGER">WAREHOUSE_MANAGER</option>
              <option value="VIEWER">VIEWER</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Member</Button>
          </div>
        </form>
      </Modal>

      <Modal open={keyModalOpen} onClose={() => setKeyModalOpen(false)} title="Generate API Key">
        <form onSubmit={handleCreateKey} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs text-slate-400 mb-1">Key Name</label>
            <Input
              required
              placeholder="Shopify Webhook Sync"
              value={keyName}
              onChange={(e) => setKeyName(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setKeyModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Generate Key</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
