"use client";

import React from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { Button } from "./ui";
import { formatInrExact } from "@/lib/plans";

interface RazorpayCheckoutBoxProps {
  totalPayableInr: number;
  planName: string;
  cycle: "annual" | "monthly";
  disabled: boolean;
  processing: boolean;
  onProceed: () => void;
}

const PAYMENT_METHODS = ["UPI", "Credit / Debit Cards", "NetBanking", "Wallets"];

export function RazorpayCheckoutBox({
  totalPayableInr,
  planName,
  cycle,
  disabled,
  processing,
  onProceed,
}: RazorpayCheckoutBoxProps) {
  return (
    <div
      data-razorpay-container="true"
      className="rounded-lg border border-[#1f1f1f] bg-[#111111] p-6 space-y-5"
    >
      {/*
        TODO(Razorpay Integration):
        1. Load Razorpay Standard Checkout script: https://checkout.razorpay.com/v1/checkout.js
        2. Call backend endpoint (e.g. POST /api/v1/subscriptions/razorpay-order) with { plan, cycle, gstin, customer }
           to receive { order_id / subscription_id, amount, currency: "INR", key }.
        3. Open new window.Razorpay({ key, order_id, handler: (res) => verifySignatureOnBackend(res) }).open().
      */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1f1f1f] pb-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Payment Method — Razorpay
          </h2>
          <p className="text-xs text-zinc-400">
            {planName} ({cycle === "annual" ? "Annual" : "Monthly"}) subscription checkout
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-300 self-start sm:self-auto">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Razorpay Ready
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {PAYMENT_METHODS.map((method) => (
          <span
            key={method}
            className="rounded border border-[#262626] bg-[#000000] px-2.5 py-1 text-[11px] font-medium text-zinc-300"
          >
            {method}
          </span>
        ))}
      </div>

      <div className="rounded-md border border-dashed border-[#262626] bg-[#000000]/70 p-3.5 text-xs text-zinc-400">
        Instant UPI QR, RuPay/Visa/Mastercard, corporate NetBanking, and GST-compliant tax invoice generated automatically upon payment verification.
      </div>

      <Button
        type="button"
        disabled={disabled || processing}
        onClick={onProceed}
        className="w-full h-11 text-sm font-semibold tabular-nums"
      >
        <Lock className="h-4 w-4" aria-hidden="true" />
        {processing
          ? "Initializing Razorpay..."
          : `Proceed to Pay ${formatInrExact(totalPayableInr)}`}
      </Button>

      <p className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
        <Lock className="h-3 w-3 text-cyan-400" aria-hidden="true" />
        Secured by Razorpay — 256-bit SSL encrypted
      </p>
    </div>
  );
}
