"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { useToast } from "@/components/ToastProvider";

export default function ContactPage() {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [godowns, setGodowns] = useState("10+");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    toast({
      title: "Enterprise inquiry received",
      description: "Our solutions team will reach out within 1 business day.",
      variant: "success",
    });
  }

  return (
    <div className="min-h-screen bg-[#000000] text-[#fafafa]">
      <header className="border-b border-[#1f1f1f]">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 md:px-6">
          <Link href="/" className="font-bold text-white">
            zer<span className="text-cyan-400">0</span>ut
          </Link>
          <Link
            href="/#pricing"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-cyan-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Pricing
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-xl px-4 py-14">
        <div className="rounded-lg border border-[#1f1f1f] bg-[#111111] p-6 space-y-5">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-400">
              Enterprise Sales
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              Custom deployment &amp; SLA inquiry
            </h1>
            <p className="mt-1 text-xs text-zinc-400">
              Unlimited godowns, dedicated hosting, custom ERP webhooks, SSO, and assisted opening-stock migration.
            </p>
          </div>

          {submitted ? (
            <div className="rounded-md border border-cyan-500/30 bg-cyan-500/10 p-4 text-xs text-cyan-200 flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-cyan-400 shrink-0" />
              <span>Thank you! We have logged your Enterprise request for {company || "your team"}.</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">Full Name</label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Priya Nair" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">Work Email</label>
                <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="priya@enterprise.in" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">Company Name</label>
                <Input required value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Apex Supply Chain Pvt Ltd" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">Godowns / Warehouses</label>
                <Input value={godowns} onChange={(e) => setGodowns(e.target.value)} />
              </div>
              <Button type="submit" className="w-full">
                Request Enterprise Proposal
              </Button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
