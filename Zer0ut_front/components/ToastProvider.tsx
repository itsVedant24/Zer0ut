"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
  actionLabel?: string;
  actionHref?: string;
}

interface ToastItem extends ToastInput {
  id: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const variant: ToastVariant = input.variant ?? "info";
      const duration =
        input.durationMs ?? (variant === "error" || variant === "warning" ? 7000 : 4000);

      setToasts((prev) => [...prev.slice(-4), { ...input, id, variant }]);

      if (duration > 0) {
        setTimeout(() => {
          dismiss(id);
        }, duration);
      }
    },
    [dismiss]
  );

  useEffect(() => {
    function handleUnauthorized() {
      toast({
        title: "Session expired. Please sign in again.",
        variant: "error",
      });
      router.push("/login");
      router.refresh();
    }
    window.addEventListener("zer0ut:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("zer0ut:unauthorized", handleUnauthorized);
  }, [router, toast]);

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => {
          const Icon =
            t.variant === "success"
              ? CheckCircle2
              : t.variant === "error"
              ? XCircle
              : t.variant === "warning"
              ? AlertTriangle
              : Info;

          const iconColor =
            t.variant === "success"
              ? "text-emerald-400"
              : t.variant === "error"
              ? "text-rose-400"
              : t.variant === "warning"
              ? "text-amber-400"
              : "text-cyan-400";

          const borderColor =
            t.variant === "error"
              ? "border-rose-500/40"
              : t.variant === "warning"
              ? "border-amber-500/40"
              : "border-[#262626]";

          return (
            <div
              key={t.id}
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-lg border bg-[#0a0a0a] p-3.5 shadow-2xl",
                borderColor
              )}
            >
              <Icon className={cn("h-4 w-4 mt-0.5 shrink-0", iconColor)} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-zinc-100">{t.title}</p>
                {t.description && (
                  <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
                    {t.description}
                  </p>
                )}
                {t.actionLabel && t.actionHref && (
                  <Link
                    href={t.actionHref}
                    onClick={() => dismiss(t.id)}
                    className="mt-1.5 inline-block text-xs font-medium text-cyan-400 hover:text-cyan-300"
                  >
                    {t.actionLabel} →
                  </Link>
                )}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                className="rounded p-0.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
