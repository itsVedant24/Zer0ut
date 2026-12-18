"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Badge, Button } from "./ui";
import { cn } from "@/lib/utils";
import {
  BillingCycle,
  PRICING_TIERS,
  PlanId,
  formatInrWhole,
} from "@/lib/plans";

export function PricingSection() {
  const [billing, setBilling] = useState<BillingCycle>("annual");
  const [selectedPlan, setSelectedPlan] = useState<PlanId>("growth");

  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="border-t border-[#1f1f1f] py-20 px-4 md:px-6"
    >
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-400">
              Transparent INR Pricing
            </p>
            <h2
              id="pricing-heading"
              className="text-2xl md:text-3xl font-bold tracking-tight text-white"
            >
              Built to scale from your first godown to nationwide distribution.
            </h2>
            <p className="text-xs text-zinc-400">
              Prices in INR, excl. 18% GST. Annual billing = 10× monthly price (2
              months free).
            </p>
          </div>

          <div
            role="group"
            aria-label="Billing cycle"
            className="inline-flex items-center rounded-md border border-[#262626] bg-[#0a0a0a] p-1 self-start"
          >
            <button
              type="button"
              aria-pressed={billing === "annual"}
              onClick={() => setBilling("annual")}
              className={cn(
                "rounded px-3.5 py-1.5 text-xs font-medium transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                billing === "annual"
                  ? "bg-cyan-500 text-black font-semibold shadow-xs"
                  : "text-zinc-400 hover:text-white"
              )}
            >
              Annual{" "}
              <span
                className={cn(
                  "ml-1 text-[10px]",
                  billing === "annual" ? "text-black/80" : "text-cyan-400"
                )}
              >
                (Save 2 mo)
              </span>
            </button>
            <button
              type="button"
              aria-pressed={billing === "monthly"}
              onClick={() => setBilling("monthly")}
              className={cn(
                "rounded px-3.5 py-1.5 text-xs font-medium transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
                billing === "monthly"
                  ? "bg-cyan-500 text-black font-semibold shadow-xs"
                  : "text-zinc-400 hover:text-white"
              )}
            >
              Monthly
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {PRICING_TIERS.map((tier) => {
            const isCustom = tier.annualPriceInr === null;
            const isSelected = selectedPlan === tier.id;
            const mainPrice = isCustom
              ? "Custom"
              : billing === "annual"
              ? formatInrWhole(tier.annualPriceInr!)
              : formatInrWhole(tier.monthlyPriceInr!);
            const unitSuffix = isCustom
              ? ""
              : billing === "annual"
              ? " / yr"
              : " / mo";
            const subtitle = isCustom
              ? "Tailored annual contract"
              : billing === "annual"
              ? `${formatInrWhole(tier.effectiveMonthlyInr!)} / mo billed annually — Save 2 months`
              : "Billed monthly, cancel anytime";

            const checkoutHref =
              tier.id === "enterprise"
                ? "/contact?plan=enterprise"
                : `/billing?plan=${tier.id}&cycle=${billing}`;

            return (
              <div
                key={tier.id}
                onClick={() => setSelectedPlan(tier.id)}
                className={cn(
                  "group relative flex flex-col justify-between rounded-lg border bg-[#111111]/90 p-5 transition-all duration-300 ease-out",
                  "hover:-translate-y-1.5 hover:border-cyan-500/60 hover:bg-gradient-to-b hover:from-cyan-500/[0.06] hover:to-[#111111]",
                  isSelected
                    ? "border-cyan-400 ring-2 ring-cyan-400/50 bg-gradient-to-b from-cyan-500/[0.08] to-[#111111]"
                    : tier.highlighted
                    ? "border-cyan-500/50"
                    : "border-[#1f1f1f]"
                )}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedPlan(tier.id)}
                      className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded cursor-pointer"
                    >
                      <h3 className="text-base font-semibold text-white">
                        {tier.name}
                      </h3>
                    </button>
                    {tier.badge && (
                      <Badge variant="cyan" className="shrink-0">
                        {tier.badge}
                      </Badge>
                    )}
                  </div>

                  <div
                    key={`${tier.id}-${billing}`}
                    className="transition-all duration-300 ease-out animate-in fade-in slide-in-from-bottom-1"
                  >
                    <div className="text-2xl font-bold text-white tabular-nums">
                      {mainPrice}
                      {unitSuffix && (
                        <span className="text-xs font-normal text-zinc-400">
                          {unitSuffix}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400 tabular-nums min-h-[2rem]">
                      {subtitle}
                    </p>
                  </div>

                  <p className="text-xs text-zinc-300 leading-relaxed">
                    {tier.audience}
                  </p>

                  <div className="rounded-md border border-[#1f1f1f] bg-[#000000] px-3 py-2 text-[11px] text-zinc-300">
                    {tier.specs}
                  </div>

                  <ul className="space-y-2 pt-1">
                    {tier.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2 text-xs text-zinc-300"
                      >
                        <Check
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-6">
                  <Link
                    href={checkoutHref}
                    onClick={(e) => e.stopPropagation()}
                    className="block"
                  >
                    <Button
                      variant={
                        isSelected || tier.highlighted ? "primary" : "secondary"
                      }
                      className="w-full"
                    >
                      {tier.ctaLabel}
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
