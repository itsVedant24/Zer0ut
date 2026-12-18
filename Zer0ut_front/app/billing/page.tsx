"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Shield } from "lucide-react";
import { Badge, Input, Select } from "@/components/ui";
import { RazorpayCheckoutBox } from "@/components/RazorpayCheckoutBox";
import { useToast } from "@/components/ToastProvider";
import {
  BillingCycle,
  formatInrExact,
  formatInrWhole,
  getPaidTier,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu & Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

function SubscriptionBillingContent() {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const planParam = searchParams.get("plan");
  const cycleParam = searchParams.get("cycle");

  const tier = getPaidTier(planParam);
  const [cycle, setCycle] = useState<BillingCycle>(
    cycleParam === "monthly" ? "monthly" : "annual"
  );

  useEffect(() => {
    if (cycleParam === "monthly" || cycleParam === "annual") {
      setCycle(cycleParam);
    }
  }, [cycleParam]);

  const [fullName, setFullName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [gstin, setGstin] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("Maharashtra");
  const [pincode, setPincode] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [processing, setProcessing] = useState(false);

  const subtotal =
    cycle === "annual"
      ? tier.annualPriceInr ?? 0
      : tier.monthlyPriceInr ?? 0;
  const gstAmount = Math.round(subtotal * 0.18 * 100) / 100;
  const totalPayable = Math.round((subtotal + gstAmount) * 100) / 100;
  const annualSavings =
    tier.monthlyPriceInr && tier.annualPriceInr
      ? tier.monthlyPriceInr * 12 - tier.annualPriceInr
      : 0;

  const isEmailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(workEmail.trim());
  const isPhoneValid = phone.replace(/\D/g, "").length >= 10;
  const isPincodeValid = /^\d{6}$/.test(pincode.trim());
  const isFormValid =
    fullName.trim().length >= 2 &&
    isEmailValid &&
    isPhoneValid &&
    companyName.trim().length >= 2 &&
    street.trim().length >= 3 &&
    city.trim().length >= 2 &&
    stateName.trim().length > 0 &&
    isPincodeValid &&
    acceptedTerms;

  function handleProceedToPay() {
    if (!isFormValid) {
      toast({
        title: "Complete required billing details",
        description: "Verify email, 10-digit phone, address, 6-digit pincode, and Terms acceptance.",
        variant: "warning",
      });
      return;
    }
    setProcessing(true);
    setTimeout(() => {
      setProcessing(false);
      toast({
        title: "Razorpay checkout ready",
        description: `${tier.name} (${cycle}) — ${formatInrExact(totalPayable)} incl. 18% GST. Connect backend order_id to launch Razorpay modal.`,
        variant: "info",
      });
    }, 500);
  }

  return (
    <div className="min-h-screen bg-[#000000] text-[#fafafa]">
      {/* Header */}
      <header className="border-b border-[#1f1f1f] bg-[#000000]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 md:px-6">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[#262626] bg-[#0a0a0a] font-mono text-sm font-bold text-white">
              z<span className="text-cyan-400">0</span>
            </span>
            <span className="text-base font-bold tracking-tight text-white">
              zer<span className="text-cyan-400">0</span>ut
            </span>
          </Link>
          <Link
            href="/#pricing"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-cyan-400 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Change Plan
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 md:px-6 py-10">
        <div className="mb-8 space-y-1">
          <p className="font-mono text-xs uppercase tracking-widest text-cyan-400">
            Subscription Checkout
          </p>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
            Complete your zer0ut subscription
          </h1>
          <p className="text-xs text-zinc-400">
            GST-compliant Indian tax invoice will be emailed and sent via WhatsApp after payment.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Billing Details + Razorpay Container */}
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-lg border border-[#1f1f1f] bg-[#111111] p-6 space-y-5">
              <h2 className="text-base font-semibold text-white">
                Billing Information
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Full Name <span className="text-cyan-400">*</span>
                  </label>
                  <Input
                    required
                    placeholder="Aarav Sharma"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Work Email (Invoice Delivery) <span className="text-cyan-400">*</span>
                  </label>
                  <Input
                    required
                    type="email"
                    placeholder="aarav@company.in"
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Phone Number (WhatsApp &amp; OTP) <span className="text-cyan-400">*</span>
                  </label>
                  <Input
                    required
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Company / Shop Name <span className="text-cyan-400">*</span>
                  </label>
                  <Input
                    required
                    placeholder="Sharma Distributors Pvt Ltd"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  GSTIN (Optional)
                </label>
                <Input
                  placeholder="27AABCU9603R1ZM"
                  maxLength={15}
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Enter GSTIN to claim 18% Input Tax Credit
                </p>
              </div>

              <div className="space-y-4 pt-1 border-t border-[#1f1f1f]">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Billing Address (GST Place of Supply)
                </h3>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Street Address <span className="text-cyan-400">*</span>
                  </label>
                  <Input
                    required
                    placeholder="Plot 14, MIDC Industrial Area"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1.5">
                      City <span className="text-cyan-400">*</span>
                    </label>
                    <Input
                      required
                      placeholder="Mumbai"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1.5">
                      State <span className="text-cyan-400">*</span>
                    </label>
                    <Select
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1.5">
                      Pincode <span className="text-cyan-400">*</span>
                    </label>
                    <Input
                      required
                      maxLength={6}
                      placeholder="400001"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, ""))}
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-start gap-2.5 pt-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#262626] bg-[#000000] accent-cyan-500"
                />
                <span>
                  I agree to the zer0ut Terms of Service, Privacy Policy, and recurring{" "}
                  {cycle} billing authorization.
                </span>
              </label>
            </section>

            <RazorpayCheckoutBox
              totalPayableInr={totalPayable}
              planName={tier.name}
              cycle={cycle}
              disabled={!isFormValid}
              processing={processing}
              onProceed={handleProceedToPay}
            />
          </div>

          {/* Right Column: Sticky Order Summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-8 rounded-lg border border-cyan-500/40 bg-[#111111] p-6 space-y-5">
            <div className="flex items-start justify-between gap-2 border-b border-[#1f1f1f] pb-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-cyan-400">
                  Order Summary
                </p>
                <h2 className="mt-1 text-lg font-bold text-white">{tier.name}</h2>
                <p className="text-xs text-zinc-400">{tier.audience}</p>
              </div>
              {tier.badge && <Badge variant="cyan">{tier.badge}</Badge>}
            </div>

            {/* Inline Cycle Switcher */}
            <div>
              <span className="block text-xs text-zinc-400 mb-2">Billing Cycle</span>
              <div
                role="group"
                aria-label="Checkout billing cycle"
                className="grid grid-cols-2 rounded-md border border-[#262626] bg-[#000000] p-1"
              >
                <button
                  type="button"
                  aria-pressed={cycle === "annual"}
                  onClick={() => setCycle("annual")}
                  className={cn(
                    "rounded py-1.5 text-xs font-medium transition-all cursor-pointer",
                    cycle === "annual"
                      ? "bg-cyan-500 text-black font-semibold"
                      : "text-zinc-400 hover:text-white"
                  )}
                >
                  Annual (Save 2 mo)
                </button>
                <button
                  type="button"
                  aria-pressed={cycle === "monthly"}
                  onClick={() => setCycle("monthly")}
                  className={cn(
                    "rounded py-1.5 text-xs font-medium transition-all cursor-pointer",
                    cycle === "monthly"
                      ? "bg-cyan-500 text-black font-semibold"
                      : "text-zinc-400 hover:text-white"
                  )}
                >
                  Monthly
                </button>
              </div>
            </div>

            {/* Limits & Included */}
            <div className="rounded-md border border-[#1f1f1f] bg-[#000000] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between text-zinc-300">
                <span className="text-zinc-500">Users</span>
                <span className="font-medium">{tier.userLimit}</span>
              </div>
              <div className="flex items-center justify-between text-zinc-300">
                <span className="text-zinc-500">Warehouses</span>
                <span className="font-medium">{tier.warehouseLimit}</span>
              </div>
              <div className="pt-2 border-t border-[#1f1f1f] space-y-1.5">
                {tier.features.slice(0, 4).map((f) => (
                  <div key={f} className="flex items-start gap-2 text-[11px] text-zinc-300">
                    <Check className="h-3.5 w-3.5 text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{f}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Price Breakdown */}
            <div className="space-y-2 text-xs tabular-nums border-t border-[#1f1f1f] pt-4">
              <div className="flex justify-between text-zinc-300">
                <span>Subtotal (excl. GST)</span>
                <span>{formatInrExact(subtotal)}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>GST (18%)</span>
                <span>{formatInrExact(gstAmount)}</span>
              </div>
              {cycle === "annual" && annualSavings > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Annual Savings (2 months free)</span>
                  <span>-{formatInrWhole(annualSavings)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#1f1f1f] pt-3 text-base font-bold text-white">
                <span>Total Payable Now</span>
                <span className="text-cyan-400">{formatInrExact(totalPayable)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1">
                <Shield className="h-3 w-3 text-cyan-400" aria-hidden="true" />
                Cancel or upgrade anytime
              </span>
              <Link href="/#pricing" className="text-cyan-400 hover:underline">
                Compare all plans
              </Link>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

export default function SubscriptionBillingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#000000] flex items-center justify-center text-xs text-zinc-400">
          Loading checkout...
        </div>
      }
    >
      <SubscriptionBillingContent />
    </Suspense>
  );
}
