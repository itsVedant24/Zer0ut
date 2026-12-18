"use client";

import React, { useEffect, useState } from "react";
import { Mail, Phone, Plus } from "lucide-react";
import { Button, Card, Input, Modal } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";

interface SupplierItem {
  id: string;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  leadTimeDays: number;
  moqDefault: number;
}

export default function SuppliersPage() {
  const { toast } = useToast();
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    contactName: "",
    email: "",
    phone: "",
    leadTimeDays: "7",
    moqDefault: "25",
  });

  async function load() {
    const items = await apiFetch<SupplierItem[]>("/api/v1/suppliers").catch(() => []);
    setSuppliers(items);
  }

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/api/v1/suppliers", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          leadTimeDays: Number(form.leadTimeDays),
          moqDefault: Number(form.moqDefault),
        }),
      });
      setModalOpen(false);
      toast({ title: "Supplier saved", description: form.name, variant: "success" });
      setForm({ name: "", contactName: "", email: "", phone: "", leadTimeDays: "7", moqDefault: "25" });
      load();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Failed to create supplier";
      setError(msg);
      toast({ title: "Failed to save supplier", description: msg, variant: "error" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Suppliers</h1>
          <p className="text-sm text-slate-400">
            Vendor lead times, minimum order quantities, and SKU assignments
          </p>
        </div>
        <Button onClick={() => { setError(""); setModalOpen(true); }}>
          <Plus className="h-4 w-4" />
          Add Supplier
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-[#0b111e] text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Lead Time</th>
                <th className="px-4 py-3">Default MOQ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {suppliers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                    No suppliers configured yet. Add a supplier to track lead times and MOQs.
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-800/30">
                  <td className="px-4 py-3 font-medium text-white">{s.name}</td>
                  <td className="px-4 py-3 text-xs text-slate-300 space-y-0.5">
                    <div>{s.contactName || "—"}</div>
                    {s.email && (
                      <div className="flex items-center gap-1 text-slate-400">
                        <Mail className="h-3 w-3" /> {s.email}
                      </div>
                    )}
                    {s.phone && (
                      <div className="flex items-center gap-1 text-slate-400">
                        <Phone className="h-3 w-3" /> {s.phone}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-cyan-300">
                    {s.leadTimeDays} days
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-200">
                    {s.moqDefault} units
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Supplier">
        <form onSubmit={handleCreate} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs text-slate-400 mb-1">Supplier Name</label>
            <Input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Contact Name</label>
              <Input
                value={form.contactName}
                onChange={(e) => setForm({ ...form, contactName: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Phone</label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Lead Time (Days)</label>
              <Input
                type="number"
                min="0"
                value={form.leadTimeDays}
                onChange={(e) => setForm({ ...form, leadTimeDays: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Default MOQ</label>
              <Input
                type="number"
                min="1"
                value={form.moqDefault}
                onChange={(e) => setForm({ ...form, moqDefault: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Supplier</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
