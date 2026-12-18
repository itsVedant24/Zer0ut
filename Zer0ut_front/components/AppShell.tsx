"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Boxes,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  ReceiptIndianRupee,
  ScrollText,
  Search,
  Settings,
  ShoppingCart,
  Sparkles,
  Truck,
  Warehouse,
  X,
} from "lucide-react";
import type { SessionPayload } from "@/lib/auth";
import { apiFetch, clearAuthSession } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { Badge } from "./ui";
import { useToast } from "./ToastProvider";

type NavRole = "ADMIN" | "WAREHOUSE_MANAGER" | "VIEWER";

const NAV_ITEMS: Array<{
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: NavRole[];
}> = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, roles: ["ADMIN", "WAREHOUSE_MANAGER", "VIEWER"] },
  { href: "/invoices", label: "Billing", icon: ReceiptIndianRupee, roles: ["ADMIN", "WAREHOUSE_MANAGER"] },
  { href: "/warehouse/scan", label: "Mobile Scanner", icon: QrCode, roles: ["ADMIN", "WAREHOUSE_MANAGER"] },
  { href: "/inventory", label: "Inventory", icon: Boxes, roles: ["ADMIN", "WAREHOUSE_MANAGER", "VIEWER"] },
  { href: "/warehouses", label: "Warehouse", icon: Warehouse, roles: ["ADMIN", "WAREHOUSE_MANAGER", "VIEWER"] },
  { href: "/ledger", label: "Ledger", icon: ScrollText, roles: ["ADMIN", "WAREHOUSE_MANAGER", "VIEWER"] },
  { href: "/purchase-orders", label: "Auto PO", icon: ShoppingCart, roles: ["ADMIN", "WAREHOUSE_MANAGER"] },
  { href: "/suppliers", label: "Suppliers", icon: Truck, roles: ["ADMIN", "WAREHOUSE_MANAGER", "VIEWER"] },
  { href: "/alerts", label: "Alerts", icon: AlertTriangle, roles: ["ADMIN", "WAREHOUSE_MANAGER", "VIEWER"] },
  { href: "/import", label: "CSV Imports", icon: FileSpreadsheet, roles: ["ADMIN", "WAREHOUSE_MANAGER"] },
  { href: "/forecasts", label: "AI Forecasts", icon: Sparkles, roles: ["ADMIN"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["ADMIN"] },
];

export function AppShell({
  session,
  children,
}: {
  session: SessionPayload;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const initializedAlertsRef = useRef(false);

  // Poll open alerts every 30s and surface newly triggered alerts as toasts
  useEffect(() => {
    let active = true;
    async function pollAlerts() {
      try {
        const alerts = await apiFetch<
          Array<{
            id: string;
            type: "LOW_STOCK" | "EXPIRY_WARNING" | "DEAD_STOCK";
            severity: "INFO" | "WARNING" | "CRITICAL";
            message: string;
            skuCode: string;
          }>
        >("/api/v1/alerts?status=OPEN");
        if (!active) return;

        if (!initializedAlertsRef.current) {
          alerts.forEach((a) => seenAlertIdsRef.current.add(a.id));
          initializedAlertsRef.current = true;
          return;
        }

        for (const a of alerts) {
          if (!seenAlertIdsRef.current.has(a.id)) {
            seenAlertIdsRef.current.add(a.id);
            toast({
              title: `${a.type.replace("_", " ")} • ${a.skuCode}`,
              description: a.message,
              variant: a.severity === "CRITICAL" ? "error" : "warning",
              actionLabel: "View Alert",
              actionHref: "/alerts",
            });
          }
        }
      } catch {
        // Ignore background poll failures
      }
    }

    pollAlerts();
    const timer = setInterval(pollAlerts, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [toast]);

  async function handleLogout() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" }).catch(() => {});
    clearAuthSession();
    toast({ title: "Signed out", variant: "info" });
    router.push("/");
    router.refresh();
  }

  function handleQuickSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = quickSearch.trim();
    router.push(q ? `/inventory?search=${encodeURIComponent(q)}` : "/inventory");
  }

  const sidebarContent = (
    <div
      className={cn(
        "flex h-full flex-col justify-between bg-[#000000] border-r border-[#1f1f1f] transition-all duration-150",
        collapsed ? "w-16" : "w-60"
      )}
    >
      <div>
        <div className="flex items-center justify-between h-14 px-4 border-b border-[#1f1f1f]">
          <Link href="/dashboard" className="flex items-center gap-2 overflow-hidden">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#262626] bg-[#0a0a0a] font-mono text-sm font-bold text-white">
              z<span className="text-cyan-400">0</span>
            </span>
            {!collapsed && (
              <span className="text-base font-bold tracking-tight text-white">
                zer<span className="text-cyan-400">0</span>ut
              </span>
            )}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex rounded-md p-1 text-zinc-500 hover:bg-[#111111] hover:text-zinc-200 cursor-pointer"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-zinc-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="p-2.5 space-y-0.5">
          {NAV_ITEMS.filter((item) => item.roles.includes(session.role)).map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#111111] text-white border border-[#262626]"
                    : "text-zinc-400 hover:bg-[#0a0a0a] hover:text-zinc-100 border border-transparent"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-cyan-400" : "text-zinc-500"
                  )}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="p-2.5 border-t border-[#1f1f1f] space-y-2">
        {!collapsed && (
          <div className="rounded-md border border-[#1f1f1f] bg-[#0a0a0a] px-3 py-2">
            <p className="text-xs font-medium text-zinc-200 truncate">{session.name}</p>
            <p className="text-[11px] text-zinc-500 truncate">{session.email}</p>
          </div>
        )}
        <button
          onClick={handleLogout}
          title={collapsed ? "Sign out" : undefined}
          className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-zinc-400 hover:bg-[#111111] hover:text-rose-400 transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sign out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#000000] text-[#fafafa]">
      <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/80" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#1f1f1f] bg-[#000000]/95 backdrop-blur px-4 md:px-6">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-md p-1.5 text-zinc-400 hover:bg-[#111111] hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleQuickSearch} className="relative max-w-xs w-full hidden sm:block">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Quick search SKU or product..."
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                className="w-full rounded-md border border-[#262626] bg-[#0a0a0a] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500 focus:outline-none"
              />
            </form>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 rounded-md border border-[#1f1f1f] bg-[#0a0a0a] px-2.5 py-1 text-xs text-zinc-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>Live Sync</span>
            </div>
            <div className="flex items-center gap-2 rounded-md border border-[#262626] bg-[#0a0a0a] px-2.5 py-1 text-xs">
              <span className="font-medium text-zinc-200 truncate max-w-[140px]">
                {session.organizationName || "Workspace"}
              </span>
              <Badge variant="cyan">{session.role}</Badge>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
