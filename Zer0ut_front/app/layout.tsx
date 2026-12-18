import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";

export const metadata: Metadata = {
  metadataBase: new URL("https://zer0ut.in"),
  title: "zer0ut — AI Inventory Management & GST Billing Software for India",
  description:
    "Stop stockouts and speed up counter billing with zer0ut. Built for Indian retailers, D2C brands, and distributors with barcode POS, WhatsApp invoices, multi-godown tracking, and AI demand forecasting.",
  keywords: [
    "inventory management software India",
    "GST billing software",
    "multi-warehouse software",
    "AI demand forecasting",
    "barcode POS",
    "distributor inventory SaaS",
    "zer0ut",
  ],
  alternates: {
    canonical: "https://zer0ut.in/",
  },
  openGraph: {
    title: "zer0ut — AI Inventory Management & GST Billing Software for India",
    description:
      "Stop stockouts and speed up counter billing with zer0ut. Built for Indian retailers, D2C brands, and distributors with barcode POS, WhatsApp invoices, multi-godown tracking, and AI demand forecasting.",
    type: "website",
    url: "https://zer0ut.in/",
    siteName: "zer0ut",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "zer0ut AI Inventory Management and GST Billing Dashboard",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "zer0ut — AI Inventory Management & GST Billing Software for India",
    description:
      "Barcode POS, WhatsApp invoices, multi-godown tracking, and AI demand forecasting built for Indian commerce.",
    images: ["/og-image.png"],
  },
  manifest: "/manifest.json",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#000000] text-[#fafafa] selection:bg-cyan-500/30 selection:text-cyan-200">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
