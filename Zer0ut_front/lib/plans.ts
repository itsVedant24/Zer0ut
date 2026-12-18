export type BillingCycle = "annual" | "monthly";
export type PaidPlanId = "starter" | "ecommerce" | "growth" | "scale";
export type PlanId = PaidPlanId | "enterprise";

export interface PricingTier {
  id: PlanId;
  name: string;
  badge?: string;
  highlighted?: boolean;
  monthlyPriceInr: number | null;
  annualPriceInr: number | null;
  effectiveMonthlyInr: number | null;
  audience: string;
  specs: string;
  userLimit: string;
  warehouseLimit: string;
  features: string[];
  ctaLabel: string;
}

export const PRICING_TIERS: PricingTier[] = [
  {
    id: "starter",
    name: "Starter",
    monthlyPriceInr: 699,
    annualPriceInr: 6990,
    effectiveMonthlyInr: 583,
    audience: "Solo kirana, single-counter retail",
    specs: "1 user (ADMIN), 1 warehouse/shop",
    userLimit: "1 user (ADMIN)",
    warehouseLimit: "1 warehouse / shop",
    features: [
      "Per-unit & per-kilo billing cart",
      "Item/cart discounts & GST tax calculation",
      "SKU barcode scan lookup",
      "Single-warehouse stock ledger & CSV import",
      "Low-stock alerts",
      "Email + capped WhatsApp invoice dispatch",
    ],
    ctaLabel: "Start Free",
  },
  {
    id: "ecommerce",
    name: "E-Commerce",
    monthlyPriceInr: 2499,
    annualPriceInr: 24990,
    effectiveMonthlyInr: 2083,
    audience: "D2C brands, marketplace & webstore sellers",
    specs: "2 users, 1 warehouse + online storefronts",
    userLimit: "2 users",
    warehouseLimit: "1 warehouse + online storefronts",
    features: [
      "Everything in Starter",
      "Real-time stock reservation & storefront sync",
      "Shipping / AWB label handoff",
      "SKU barcode picking",
      "Higher Email / WhatsApp invoice allowance",
      "CSV / order ledger export for GST & CA",
    ],
    ctaLabel: "Get Started",
  },
  {
    id: "growth",
    name: "Growth",
    badge: "Recommended Flagship",
    highlighted: true,
    monthlyPriceInr: 3999,
    annualPriceInr: 39990,
    effectiveMonthlyInr: 3333,
    audience: "Growing retailer / regional distributor",
    specs: "5 users (ADMIN + WAREHOUSE_MANAGER), up to 3 warehouses",
    userLimit: "5 users (ADMIN + WAREHOUSE_MANAGER)",
    warehouseLimit: "Up to 3 warehouses",
    features: [
      "Everything in E-Commerce",
      "Full WAREHOUSE_MANAGER role access & 3 godowns",
      "Supplier directory & credit balances",
      "Rule-based Auto PO drafts",
      "Limited forecasting (top 100 SKUs / 30d horizon)",
      "1-click Tally / Zoho Books export + 1 read-only CA view",
    ],
    ctaLabel: "Get Started",
  },
  {
    id: "scale",
    name: "Scale / Professional",
    monthlyPriceInr: 9899,
    annualPriceInr: 98990,
    effectiveMonthlyInr: 8249,
    audience: "Multi-godown distributor / regional chain",
    specs: "15 users, up to 10 warehouses",
    userLimit: "15 users",
    warehouseLimit: "Up to 10 warehouses",
    features: [
      "Everything in Growth",
      "Full AI demand forecasting (unlimited SKUs)",
      "Safety-stock & dead-stock alerts",
      "Inter-warehouse stock transfers",
      "Consolidated sales analytics & granular RBAC",
      "Exportable audit logs & priority support",
    ],
    ctaLabel: "Start Scale Trial",
  },
  {
    id: "enterprise",
    name: "Enterprise",
    monthlyPriceInr: null,
    annualPriceInr: null,
    effectiveMonthlyInr: null,
    audience: "Large enterprises & complex supply networks",
    specs: "Unlimited godowns, SKUs & custom SLAs",
    userLimit: "Unlimited users",
    warehouseLimit: "Unlimited godowns & SKUs",
    features: [
      "Everything in Scale",
      "Dedicated / isolated hosting option",
      "Custom ERP / API webhooks & SSO",
      "Assisted opening-stock migration",
      "24/7 engineering support & SLA guarantees",
    ],
    ctaLabel: "Contact Us",
  },
];

export function formatInrWhole(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatInrExact(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getPaidTier(planParam?: string | null): PricingTier {
  const normalized = (planParam ?? "").toLowerCase();
  const match = PRICING_TIERS.find(
    (t) => t.id === normalized && t.monthlyPriceInr !== null
  );
  return match ?? PRICING_TIERS.find((t) => t.id === "growth")!;
}
