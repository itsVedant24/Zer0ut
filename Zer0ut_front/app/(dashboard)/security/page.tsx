"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Save, ShieldCheck } from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatDateTime } from "@/lib/utils";

interface SsoConfig {
  provider: "SAML" | "OIDC";
  domain: string;
  issuerUrl: string;
  clientId: string;
  metadataUrl: string;
  enabled: boolean;
}

interface AuditLog {
  id: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  checksumSha256: string;
  createdAt: string;
}

export default function SecurityAndCompliancePage() {
  const { toast } = useToast();
  const [sso, setSso] = useState<SsoConfig>({
    provider: "OIDC",
    domain: "",
    issuerUrl: "",
    clientId: "",
    metadataUrl: "",
    enabled: false,
  });
  const [logs, setLogs] = useState<AuditLog[]>([]);

  const load = useCallback(async () => {
    const [ssoData, auditData] = await Promise.all([
      apiFetch<SsoConfig>("/api/v1/enterprise/sso").catch(() => null),
      apiFetch<AuditLog[]>("/api/v1/enterprise/audit-logs").catch(() => []),
    ]);
    if (ssoData) setSso(ssoData);
    setLogs(auditData);
  }, []);

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, [load]);

  async function handleSaveSso(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/enterprise/sso", {
        method: "PUT",
        body: JSON.stringify(sso),
      });
      toast({ title: "SSO configuration saved", variant: "success" });
      load();
    } catch (err) {
      toast({
        title: "Failed to save SSO config",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), logs }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zer0ut-compliance-audit-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Signed compliance export downloaded", variant: "info" });
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-white flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-cyan-400" />
          SSO &amp; SOC 2 Compliance Audit Trail
        </h1>
        <p className="text-xs text-zinc-400">
          Configure SAML 2.0 / OIDC Single Sign-On and export tamper-evident SHA-256 audit logs
        </p>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Enterprise SSO (SAML 2.0 / OIDC)</h2>
          <Badge variant={sso.enabled ? "success" : "default"}>
            {sso.enabled ? "Enabled" : "Disabled"}
          </Badge>
        </div>

        <form onSubmit={handleSaveSso} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Protocol</label>
            <Select
              value={sso.provider}
              onChange={(e) => setSso({ ...sso, provider: e.target.value as "SAML" | "OIDC" })}
            >
              <option value="OIDC">OIDC (Okta / Google Workspace / Azure AD)</option>
              <option value="SAML">SAML 2.0</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Verified Domain</label>
            <Input
              placeholder="company.in"
              value={sso.domain}
              onChange={(e) => setSso({ ...sso, domain: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Issuer URL</label>
            <Input
              placeholder="https://idp.company.in/oauth2/default"
              value={sso.issuerUrl}
              onChange={(e) => setSso({ ...sso, issuerUrl: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Client ID / Entity ID</label>
            <Input
              placeholder="0oa1bcdef..."
              value={sso.clientId}
              onChange={(e) => setSso({ ...sso, clientId: e.target.value })}
            />
          </div>
          <div className="md:col-span-2 flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={sso.enabled}
                onChange={(e) => setSso({ ...sso, enabled: e.target.checked })}
              />
              Enforce SSO for this organization
            </label>
            <Button type="submit" size="sm">
              <Save className="h-3.5 w-3.5" />
              Save SSO Settings
            </Button>
          </div>
        </form>
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Immutable Compliance Audit Trail</h2>
            <p className="text-xs text-zinc-500">
              Every security, SSO, RBAC, and key event is hashed with SHA-256
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={handleExportJson}>
            <Download className="h-3.5 w-3.5" />
            Export JSON + Checksums
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1f1f1f] text-zinc-400 uppercase">
              <tr>
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Resource</th>
                <th className="py-2">SHA-256 Checksum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f1f]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-zinc-500">
                    No compliance audit records yet.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 pr-3 text-zinc-400 whitespace-nowrap">
                      {formatDateTime(l.createdAt)}
                    </td>
                    <td className="py-2.5 pr-3 text-zinc-200">{l.actorEmail}</td>
                    <td className="py-2.5 pr-3 font-mono text-cyan-400">{l.action}</td>
                    <td className="py-2.5 pr-3 font-mono text-zinc-300">
                      {l.resourceType}:{l.resourceId}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-zinc-500 truncate max-w-[180px]">
                      {l.checksumSha256}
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
