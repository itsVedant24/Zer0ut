import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Boxes,
  GitCompareArrows,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui";
import { PricingSection } from "@/components/PricingSection";

const FEATURES = [
  {
    icon: Boxes,
    title: "Real-Time Multi-Godown Visibility",
    desc: "Track on-hand, reserved, and available stock across every warehouse and fulfillment center in O(1) ledger-backed balances.",
  },
  {
    icon: Sparkles,
    title: "AI Demand Forecasting & Seasonality",
    desc: "Anticipate demand spikes across Indian festival peaks (Diwali, EOSS) and monsoon disruptions before stockouts happen.",
  },
  {
    icon: BellRing,
    title: "Automated Low-Stock, Expiry & Dead-Stock Alerts",
    desc: "Rule-based evaluations trigger instant notifications on every ledger mutation—never miss an expiring batch or stalled SKU.",
  },
  {
    icon: ShieldCheck,
    title: "Immutable Ledger, Suppliers & REST API",
    desc: "Append-only stock ledger for clean compliance audits, supplier lead-time/MOQ tracking, and SHA-256 Bearer API keys.",
  },
];

const FLOW_STEPS = [
  "Sales & Stock Data",
  "Multi-Warehouse",
  "AI Forecast Engine",
  "Smart Alerts",
  "Auto PO Drafts",
  "Live Dashboard",
];

export default async function HomePage() {
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "zer0ut",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: "https://zer0ut.in/",
    description:
      "AI inventory management, multi-godown stock tracking, barcode POS, and GST billing software built for India.",
    offers: [
      {
        "@type": "Offer",
        name: "Starter",
        price: "699",
        priceCurrency: "INR",
        url: "https://zer0ut.in/billing?plan=starter&cycle=monthly",
      },
      {
        "@type": "Offer",
        name: "E-Commerce",
        price: "2499",
        priceCurrency: "INR",
        url: "https://zer0ut.in/billing?plan=ecommerce&cycle=monthly",
      },
      {
        "@type": "Offer",
        name: "Growth",
        price: "3999",
        priceCurrency: "INR",
        url: "https://zer0ut.in/billing?plan=growth&cycle=monthly",
      },
      {
        "@type": "Offer",
        name: "Scale / Professional",
        price: "9899",
        priceCurrency: "INR",
        url: "https://zer0ut.in/billing?plan=scale&cycle=monthly",
      },
    ],
  };

  return (
    <div className="min-h-screen bg-[#000000] text-[#fafafa]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#1f1f1f] bg-[#000000]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 md:px-6">
          <Link href="/" aria-label="zer0ut Home" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md border border-[#262626] bg-[#0a0a0a] font-mono text-sm font-bold text-white">
              z<span className="text-cyan-400">0</span>
            </span>
            <span className="text-base font-bold tracking-tight text-white">
              zer<span className="text-cyan-400">0</span>ut
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-400">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
            <a href="#pricing" className="hover:text-white transition-colors">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Login
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="px-4 md:px-6 pt-16 pb-20">
        <div className="mx-auto max-w-6xl space-y-12">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 rounded-md border border-[#262626] bg-[#0a0a0a] px-3 py-1 text-xs text-zinc-300">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
              <span>Multi-tenant inventory OS • Built for India</span>
            </div>

            <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-white leading-[1.08]">
              Zero-surprise inventory management.
            </h1>

            <p className="text-base md:text-lg text-zinc-400 leading-relaxed max-w-2xl">
              Real-time multi-godown tracking, AI demand forecasting, and automated
              purchase-order drafts built for modern Indian D2C, wholesalers, and
              distributors.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link href="/register">
                <Button>
                  Start Free
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="secondary">Sign In</Button>
              </Link>
            </div>
          </div>

          {/* Minimalist #0a0a0a UI Wireframe Preview */}
          <div
            role="img"
            aria-label="zer0ut dashboard preview showing active SKUs, godown distribution, and atomic ledger stream"
            className="rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] p-4 md:p-6"
          >
            <div className="flex items-center justify-between border-b border-[#1f1f1f] pb-3 mb-5">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
                <span className="ml-2 font-mono text-[11px] text-zinc-500">
                  zer0ut.app/dashboard
                </span>
              </div>
              <span className="font-mono text-[11px] text-cyan-400">
                APPEND-ONLY LEDGER • ACID SYNC
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
              {["Active SKUs", "Godown Value", "Open Alerts", "Expiring Batches"].map(
                (label, idx) => (
                  <div
                    key={label}
                    className="rounded-md border border-[#1f1f1f] bg-[#000000] p-3.5"
                  >
                    <div className="text-[11px] text-zinc-500">{label}</div>
                    <div className="mt-2 h-5 w-20 rounded bg-[#111111] border border-[#1f1f1f]" />
                    <div
                      className={`mt-2 h-1.5 rounded-full ${
                        idx === 0 ? "w-3/4 bg-cyan-500/40" : "w-1/2 bg-zinc-800"
                      }`}
                    />
                  </div>
                )
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 rounded-md border border-[#1f1f1f] bg-[#000000] p-4 h-44 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Multi-Godown Distribution</span>
                  <BarChart3 className="h-4 w-4 text-cyan-400" />
                </div>
                <div className="flex items-end gap-3 h-24 pt-2">
                  {[45, 72, 58, 88, 64, 92, 50].map((h, i) => (
                    <div
                      key={i}
                      style={{ height: `${h}%` }}
                      className="flex-1 rounded-t border border-cyan-500/30 bg-cyan-500/15"
                    />
                  ))}
                </div>
              </div>
              <div className="rounded-md border border-[#1f1f1f] bg-[#000000] p-4 h-44 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Atomic Ledger Stream</span>
                  <GitCompareArrows className="h-4 w-4 text-blue-400" />
                </div>
                <div className="space-y-2">
                  {[1, 2, 3].map((row) => (
                    <div
                      key={row}
                      className="flex items-center justify-between rounded border border-[#1f1f1f] bg-[#0a0a0a] px-2.5 py-1.5"
                    >
                      <div className="h-2.5 w-20 rounded bg-zinc-800" />
                      <div className="h-2.5 w-10 rounded bg-cyan-500/30" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="border-t border-[#1f1f1f] py-20 px-4 md:px-6">
        <div className="mx-auto max-w-6xl space-y-10">
          <div className="space-y-2 max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-400">
              Core Capabilities
            </p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
              Engineered for high-velocity inventory control.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] p-6 space-y-3"
                >
                  <div className="inline-flex rounded-md border border-[#262626] bg-[#000000] p-2 text-cyan-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-base font-semibold text-white">{f.title}</h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-[#1f1f1f] py-20 px-4 md:px-6">
        <div className="mx-auto max-w-6xl space-y-8">
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-widest text-cyan-400">
              How It Works
            </p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-white">
              From raw stock movements to automated replenishment.
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {FLOW_STEPS.map((step, idx) => (
              <div
                key={step}
                className="rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] p-4 flex flex-col justify-between gap-3"
              >
                <span className="font-mono text-xs text-cyan-400 tabular-nums">
                  0{idx + 1}
                </span>
                <span className="text-xs font-semibold text-zinc-100">{step}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <PricingSection />

      {/* Footer */}
      <footer className="border-t border-[#1f1f1f] py-10 px-4 md:px-6">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white">
              zer<span className="text-cyan-400">0</span>ut
            </span>
            <span>• Zero-surprise inventory management</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-zinc-200">
              Features
            </a>
            <a href="#pricing" className="hover:text-zinc-200">
              Pricing
            </a>
            <Link href="/login" className="hover:text-zinc-200">
              Login
            </Link>
            <Link href="/settings" className="hover:text-zinc-200">
              API Docs
            </Link>
          </div>
          <div>© {new Date().getFullYear()} zer0ut. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}
