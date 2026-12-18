"use client";

import React, { useEffect, useState } from "react";
import { MapPin, Plus, Warehouse as WarehouseIcon } from "lucide-react";
import { Badge, Button, Card, Input, Modal } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";

interface WarehouseItem {
  id: string;
  name: string;
  code: string;
  location: string;
  isActive: boolean;
}

export default function WarehousesPage() {
  const { toast } = useToast();
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: "", code: "", location: "" });
  const [error, setError] = useState("");

  async function load() {
    const items = await apiFetch<WarehouseItem[]>("/api/v1/warehouses").catch(() => []);
    setWarehouses(items);
  }

  useEffect(() => {
    queueMicrotask(() => { void load(); });
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/api/v1/warehouses", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setModalOpen(false);
      toast({ title: "Warehouse added", description: `${form.code.toUpperCase()} is now active`, variant: "success" });
      setForm({ name: "", code: "", location: "" });
      load();
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Failed to create warehouse";
      setError(msg);
      toast({ title: "Could not add warehouse", description: msg, variant: "error" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Warehouses</h1>
          <p className="text-sm text-slate-400">
            Manage fulfillment hubs, depots, and distribution centers
          </p>
        </div>
        <Button onClick={() => { setError(""); setModalOpen(true); }}>
          <Plus className="h-4 w-4" />
          Add Warehouse
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {warehouses.length === 0 ? (
          <Card className="md:col-span-3 p-8 text-center text-sm text-slate-500">
            No warehouses configured yet. Add your first warehouse to begin tracking stock.
          </Card>
        ) : (
          warehouses.map((wh) => (
          <Card key={wh.id} className="p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="rounded-lg bg-cyan-500/10 p-2 text-cyan-400">
                  <WarehouseIcon className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-white">{wh.name}</h3>
                  <span className="font-mono text-xs text-cyan-300">{wh.code}</span>
                </div>
              </div>
              <Badge variant={wh.isActive ? "success" : "default"}>
                {wh.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <MapPin className="h-3.5 w-3.5" />
              {wh.location || "No location specified"}
            </div>
          </Card>
        ))
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Warehouse">
        <form onSubmit={handleCreate} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs text-slate-400 mb-1">Warehouse Name</label>
            <Input
              required
              placeholder="Dallas South Hub"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Warehouse Code</label>
            <Input
              required
              placeholder="WH-DFW"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Location</label>
            <Input
              placeholder="Dallas, TX"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Warehouse</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
