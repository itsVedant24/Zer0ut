import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function getStockHealth(availableQty: number, reorderPoint: number): {
  label: "Healthy" | "Low Stock" | "Out of Stock";
  variant: "success" | "warning" | "danger";
} {
  if (availableQty <= 0) return { label: "Out of Stock", variant: "danger" };
  if (availableQty <= reorderPoint) return { label: "Low Stock", variant: "warning" };
  return { label: "Healthy", variant: "success" };
}
