"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Eye,
  Mail,
  MessageCircle,
  PauseCircle,
  Plus,
  Printer,
  ReceiptIndianRupee,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { ScanEvent, useBarcodeScanner } from "@/hooks/useBarcodeScanner";
import { getBarcodeSettings } from "@/lib/barcode-settings";

type TenderMethod = "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" | "CREDIT";
type GstType = "INTRA_STATE" | "INTER_STATE";

interface Warehouse {
  id: string;
  code: string;
  name: string;
}

interface ProductOption {
  id: string;
  skuCode: string;
  barcode?: string | null;
  hsnCode?: string | null;
  name: string;
  hasExpiry?: boolean;
  sellingPrice: number;
  inventoryBalances: Array<{ warehouseId: string; availableQty: number }>;
}

interface BatchOption {
  id: string;
  batchNumber: string;
  expiryDate: string | null;
  remainingQty: number;
}

interface CartLine {
  productId: string;
  skuCode: string;
  hsnCode: string;
  productName: string;
  unitPrice: number;
  availableQty: number;
  quantity: number;
  unitMode: "UNIT" | "KG";
  batchId?: string;
  batchNumber?: string;
  discountType: "AMOUNT" | "PERCENT";
  discountValue: number;
  taxRate: number;
}

interface PaymentLine {
  method: TenderMethod;
  amount: string;
  referenceNote: string;
}

interface HeldCart {
  id: string;
  label: string;
  warehouseId: string;
  gstType: GstType;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  cartDiscType: "AMOUNT" | "PERCENT";
  cartDiscVal: string;
  cartTaxRate: string;
  cart: CartLine[];
  savedAt: string;
}

interface InvoiceItemRecord {
  id: string;
  productId: string;
  skuCode: string;
  productName: string;
  hsnCode?: string;
  batchId?: string | null;
  batchNumber?: string;
  quantity: number;
  unitMode: "UNIT" | "KG";
  pricingMode?: "PER_UNIT" | "PER_KILO";
  unitLabel?: string;
  quantityDecimal: number;
  unitPrice: number;
  lineGross?: number;
  discountType: "AMOUNT" | "PERCENT";
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  lineTotal: number;
}

interface InvoicePaymentRecord {
  id: string;
  method: TenderMethod;
  amount: number;
  referenceNote: string;
  createdAt: string;
}

interface CreditNoteRecord {
  id: string;
  creditNoteNumber: string;
  reason: string;
  totalRefundAmount: number;
  createdAt: string;
  items: Array<{
    id: string;
    invoiceItemId: string;
    skuCode: string;
    productName: string;
    quantityDecimal: number;
    unitLabel: string;
    refundAmount: number;
  }>;
}

interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  organizationName?: string;
  warehouseId?: string;
  warehouseName?: string;
  gstType?: GstType;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  subtotalAmount: number;
  itemDiscountTotal: number;
  cartDiscountType?: "AMOUNT" | "PERCENT";
  cartDiscountValue?: number;
  cartDiscountAmount: number;
  totalDiscount?: number;
  taxableAmount?: number;
  cartTaxRate?: number;
  taxTotal: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  grandTotal: number;
  paidAmount?: number;
  balanceDue?: number;
  paymentState?: "PAID" | "PARTIAL" | "CREDIT";
  status: string;
  deliveryStatus?: string;
  emailDeliveryStatus?: "PENDING" | "SENT" | "FAILED";
  whatsappDeliveryStatus?: "PENDING" | "SENT" | "FAILED";
  emailSentAt: string | null;
  whatsappSentAt: string | null;
  issuedAt?: string;
  createdAt: string;
  items?: InvoiceItemRecord[];
  payments?: InvoicePaymentRecord[];
  creditNotes?: CreditNoteRecord[];
}

const CATALOG_CACHE_KEY = "zer0ut_billing_catalog_cache_v1";
const HELD_CARTS_KEY = "zer0ut_billing_held_carts_v1";

export default function BillingPage() {
  const { toast } = useToast();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [billingActive, setBillingActive] = useState(false);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [syncingCatalog, setSyncingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [warehouseId, setWarehouseId] = useState("");
  const [gstType, setGstType] = useState<GstType>("INTRA_STATE");
  const [productQuery, setProductQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<ProductOption | null>(null);
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState("");
  const [addQty, setAddQty] = useState("1");
  const [addUnitMode, setAddUnitMode] = useState<"UNIT" | "KG">("UNIT");
  const [addDiscType, setAddDiscType] = useState<"AMOUNT" | "PERCENT">("AMOUNT");
  const [addDiscVal, setAddDiscVal] = useState("0");
  const [addTaxRate, setAddTaxRate] = useState("18");

  const [cart, setCart] = useState<CartLine[]>([]);
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>([]);
  const [cartDiscType, setCartDiscType] = useState<"AMOUNT" | "PERCENT">("AMOUNT");
  const [cartDiscVal, setCartDiscVal] = useState("0");
  const [cartTaxRate, setCartTaxRate] = useState("0");

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [payments, setPayments] = useState<PaymentLine[]>([
    { method: "CASH", amount: "", referenceNote: "" },
  ]);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `idem_${Date.now()}`
  );
  const [submitting, setSubmitting] = useState(false);

  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);
  const [returnMode, setReturnMode] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [returnQtys, setReturnQtys] = useState<Record<string, string>>({});
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const [settleMethod, setSettleMethod] = useState<TenderMethod>("UPI");
  const [settleAmt, setSettleAmt] = useState("");
  const [settleNote, setSettleNote] = useState("");

  // Hydrate offline catalog cache + held carts on mount
  useEffect(() => {
    try {
      const cached = localStorage.getItem(CATALOG_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as { products: ProductOption[]; savedAt: string };
        if (Array.isArray(parsed.products) && parsed.products.length > 0) {
          setProducts(parsed.products);
          setLastSyncedAt(parsed.savedAt);
        }
      }
      const heldRaw = localStorage.getItem(HELD_CARTS_KEY);
      if (heldRaw) {
        const parsedHeld = JSON.parse(heldRaw) as HeldCart[];
        if (Array.isArray(parsedHeld)) setHeldCarts(parsedHeld);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(HELD_CARTS_KEY, JSON.stringify(heldCarts));
    } catch {
      // ignore
    }
  }, [heldCarts]);

  const loadData = useCallback(
    async (showSuccessToast = false) => {
      setSyncingCatalog(true);
      setCatalogError("");
      try {
        const [whList, prodResp, invList] = await Promise.all([
          apiFetch<Warehouse[]>("/api/v1/warehouses"),
          apiFetch<{ products: ProductOption[] }>("/api/v1/products?size=200&status=active"),
          apiFetch<InvoiceRecord[]>("/api/v1/invoices"),
        ]);
        const loadedProducts = prodResp.products ?? [];
        setWarehouses(whList);
        setWarehouseId((prev) => prev || whList[0]?.id || "");
        setProducts(loadedProducts);
        setInvoices(invList);
        const nowIso = new Date().toISOString();
        setLastSyncedAt(nowIso);
        try {
          localStorage.setItem(
            CATALOG_CACHE_KEY,
            JSON.stringify({ products: loadedProducts, savedAt: nowIso })
          );
        } catch {
          // ignore
        }
        if (showSuccessToast) {
          toast({
            title: "Catalog synced",
            description: `${loadedProducts.length} active product(s) cached for instant lookup`,
            variant: "success",
          });
        }
      } catch (err) {
        const msg =
          err instanceof ApiClientError
            ? `[${err.status}] ${err.message}`
            : err instanceof Error
            ? err.message
            : "Failed to sync catalog";
        setCatalogError(products.length > 0 ? "" : msg);
        toast({
          title: products.length > 0 ? "Using cached catalog (offline)" : "Catalog sync failed",
          description: msg,
          variant: products.length > 0 ? "warning" : "error",
        });
      } finally {
        setSyncingCatalog(false);
      }
    },
    [toast, products.length]
  );

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load FEFO batches whenever selectedProduct or warehouse changes
  useEffect(() => {
    if (!selectedProduct || !warehouseId) {
      setBatches([]);
      setSelectedBatchId("");
      return;
    }
    apiFetch<BatchOption[]>(
      `/api/v1/invoices/batches?productId=${encodeURIComponent(selectedProduct.id)}&warehouseId=${encodeURIComponent(warehouseId)}`
    )
      .then((list) => {
        setBatches(list);
        setSelectedBatchId(list[0]?.id ?? "");
      })
      .catch(() => {
        setBatches([]);
        setSelectedBatchId("");
      });
  }, [selectedProduct, warehouseId]);

  const getAvailableForWarehouse = useCallback(
    (p: ProductOption): number => {
      const bal = p.inventoryBalances.find((b) => b.warehouseId === warehouseId);
      return bal ? bal.availableQty : 0;
    },
    [warehouseId]
  );

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 20);
    const words = q.split(/\s+/).filter(Boolean);
    return products
      .filter((p) => {
        const haystack = `${p.name} ${p.skuCode} ${p.barcode ?? ""} ${p.hsnCode ?? ""}`.toLowerCase();
        return words.every((w) => haystack.includes(w));
      })
      .slice(0, 25);
  }, [products, productQuery]);

  const resetIdempotencyKey = useCallback(() => {
    setIdempotencyKey(
      typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `idem_${Date.now()}`
    );
  }, []);

  const addProductToCart = useCallback(
    (product: ProductOption, qtyNum: number, mode: "UNIT" | "KG", batchOpt?: BatchOption | null) => {
      const avail = getAvailableForWarehouse(product);
      if (qtyNum <= 0 || Number.isNaN(qtyNum)) return;
      const requiredUnits = Math.max(1, Math.ceil(qtyNum));

      if (avail < requiredUnits) {
        toast({
          title: "Insufficient stock",
          description: `${product.name} (${product.skuCode}) has only ${avail} available in selected warehouse`,
          variant: "error",
        });
        return;
      }

      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (c) => c.productId === product.id && c.unitMode === mode && (c.batchId ?? "") === (batchOpt?.id ?? "")
        );
        if (existingIdx >= 0) {
          const nextQty = Number((prev[existingIdx].quantity + qtyNum).toFixed(3));
          if (Math.ceil(nextQty) > avail) {
            toast({
              title: "Stock limit reached",
              description: `Only ${avail} units available for ${product.name}`,
              variant: "warning",
            });
            return prev;
          }
          const updated = [...prev];
          updated[existingIdx] = { ...updated[existingIdx], quantity: nextQty };
          return updated;
        }
        return [
          ...prev,
          {
            productId: product.id,
            skuCode: product.skuCode,
            hsnCode: product.hsnCode ?? "",
            productName: product.name,
            unitPrice: Number(product.sellingPrice),
            availableQty: avail,
            quantity: qtyNum,
            unitMode: mode,
            batchId: batchOpt?.id,
            batchNumber: batchOpt?.batchNumber,
            discountType: addDiscType,
            discountValue: Math.max(0, Number(addDiscVal) || 0),
            taxRate: Math.max(0, Number(addTaxRate) || 0),
          },
        ];
      });
      resetIdempotencyKey();

      toast({
        title: `Added ${product.name} to cart`,
        description: `${qtyNum} ${mode === "KG" ? "kg" : "unit(s)"} × ${formatCurrency(Number(product.sellingPrice))}`,
        variant: "success",
      });
    },
    [getAvailableForWarehouse, toast, addDiscType, addDiscVal, addTaxRate, resetIdempotencyKey]
  );

  const handleBillingScan = useCallback(
    async (event: ScanEvent) => {
      const scanned = event.code.trim();
      const norm = scanned.toLowerCase();
      let matched = products.find(
        (p) =>
          (p.barcode && p.barcode.toLowerCase() === norm) ||
          p.skuCode.toLowerCase() === norm ||
          p.id.toLowerCase() === norm
      );

      if (!matched) {
        try {
          matched = await apiFetch<ProductOption>(
            `/api/v1/products/resolve?code=${encodeURIComponent(scanned)}`
          );
        } catch {
          matched = undefined;
        }
      }

      if (matched) {
        setSelectedProduct(matched);
        setProductQuery(matched.name);
        if (getBarcodeSettings().autoAddInBilling) {
          addProductToCart(matched, Math.max(0.01, Number(addQty) || 1), addUnitMode);
        } else {
          toast({
            title: `Resolved (${event.source}): ${matched.name}`,
            description: "Ready to add to cart",
            variant: "info",
          });
        }
      } else {
        toast({
          title: `No SKU found for scanned code: ${scanned}`,
          description: "Search by product name in the catalog box.",
          variant: "error",
        });
        searchInputRef.current?.focus();
      }
    },
    [products, addProductToCart, addQty, addUnitMode, toast]
  );

  const {
    videoRef,
    cameraActive,
    startCameraScan: startBarcodeScan,
  } = useBarcodeScanner({
    enabled: billingActive,
    onScan: (ev) => {
      void handleBillingScan(ev);
    },
    onCameraError: (msg) => {
      toast({ title: "Scanner Notice", description: msg, variant: "warning" });
    },
  });

  function handleAddSelected(e: React.FormEvent) {
    e.preventDefault();
    const qNorm = productQuery.trim().toLowerCase();
    const exactMatch = products.find(
      (p) =>
        (p.barcode && p.barcode.toLowerCase() === qNorm) ||
        p.skuCode.toLowerCase() === qNorm
    );
    const target = exactMatch ?? selectedProduct ?? filteredProducts[0];
    if (!target) {
      toast({ title: "No matching product selected", variant: "warning" });
      return;
    }
    const qtyNum = Number(addQty);
    if (!qtyNum || qtyNum <= 0) {
      toast({ title: "Enter a valid quantity > 0", variant: "warning" });
      return;
    }
    const batchOpt = batches.find((b) => b.id === selectedBatchId) ?? batches[0] ?? null;
    addProductToCart(target, qtyNum, addUnitMode, batchOpt);
    if (exactMatch) {
      setProductQuery("");
      setSelectedProduct(null);
    }
  }

  function updateCartLine(idx: number, patch: Partial<CartLine>) {
    setCart((prev) =>
      prev.map((line, i) => (i === idx ? { ...line, ...patch } : line))
    );
    resetIdempotencyKey();
  }

  // Live cart totals calculation
  let subtotal = 0;
  let itemDiscountTotal = 0;
  let itemTaxTotal = 0;
  let afterItemDiscount = 0;

  for (const line of cart) {
    const gross = line.unitPrice * line.quantity;
    const disc =
      line.discountType === "PERCENT"
        ? (gross * line.discountValue) / 100
        : Math.min(gross, line.discountValue);
    const taxable = Math.max(0, gross - disc);
    const tax = (taxable * line.taxRate) / 100;
    subtotal += gross;
    itemDiscountTotal += disc;
    afterItemDiscount += taxable;
    itemTaxTotal += tax;
  }

  const cartDiscValNum = Math.max(0, Number(cartDiscVal) || 0);
  const cartDiscountAmount =
    cartDiscType === "PERCENT"
      ? (afterItemDiscount * cartDiscValNum) / 100
      : Math.min(afterItemDiscount, cartDiscValNum);
  const cartTaxable = Math.max(0, afterItemDiscount - cartDiscountAmount);
  const cartTaxAmt = (cartTaxable * Math.max(0, Number(cartTaxRate) || 0)) / 100;
  const taxTotal = itemTaxTotal + cartTaxAmt;
  const grandTotal = Math.round((cartTaxable + taxTotal) * 100) / 100;
  const cgstPreview = gstType === "INTRA_STATE" ? taxTotal / 2 : 0;
  const sgstPreview = gstType === "INTRA_STATE" ? taxTotal - cgstPreview : 0;
  const igstPreview = gstType === "INTER_STATE" ? taxTotal : 0;

  // Split-payment live totals
  const enteredPaid = payments.reduce((sum, p) => {
    if (p.method === "CREDIT") return sum;
    return sum + Math.max(0, Number(p.amount) || 0);
  }, 0);
  const effectivePaid =
    payments.length === 1 && payments[0].amount === "" && payments[0].method !== "CREDIT"
      ? grandTotal
      : Math.min(grandTotal, enteredPaid);
  const balanceDuePreview = Math.max(0, Math.round((grandTotal - effectivePaid) * 100) / 100);

  const submitInvoice = useCallback(async () => {
    if (cart.length === 0 || !warehouseId || submitting) return;
    setSubmitting(true);
    try {
      const normalizedPayments =
        payments.length === 1 && payments[0].amount === ""
          ? [
              {
                method: payments[0].method,
                amount: grandTotal,
                referenceNote: payments[0].referenceNote.trim(),
              },
            ]
          : payments
              .filter((p) => (Number(p.amount) || 0) > 0)
              .map((p) => ({
                method: p.method,
                amount: Number(p.amount),
                referenceNote: p.referenceNote.trim(),
              }));

      const inv = await apiFetch<InvoiceRecord>("/api/v1/invoices", {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          warehouseId,
          gstType,
          customerName: customerName.trim() || "Walk-in",
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          cartDiscountType: cartDiscType,
          cartDiscountValue: cartDiscValNum,
          cartTaxRate: Math.max(0, Number(cartTaxRate) || 0),
          items: cart.map((c) => ({
            productId: c.productId,
            quantity: c.quantity,
            unitMode: c.unitMode,
            batchId: c.batchId || null,
            discountType: c.discountType,
            discountValue: c.discountValue,
            taxRate: c.taxRate,
          })),
          payments: normalizedPayments,
        }),
      });
      toast({
        title: `Invoice ${inv.invoiceNumber} created`,
        description: `${formatCurrency(Number(inv.grandTotal))} • ${inv.paymentState ?? "PAID"} • Stock deducted`,
        variant: "success",
      });
      setCart([]);
      setSelectedProduct(null);
      setProductQuery("");
      setCustomerName("");
      setCustomerEmail("");
      setCustomerPhone("");
      setCartDiscVal("0");
      setPayments([{ method: "CASH", amount: "", referenceNote: "" }]);
      resetIdempotencyKey();
      setBillingActive(false);
      setSelectedInvoice(inv);
      await loadData();
    } catch (err) {
      const desc =
        err instanceof ApiClientError
          ? `[${err.status}] ${err.message}`
          : err instanceof Error && err.message
          ? err.message
          : "Error creating invoice";
      toast({
        title: "Checkout failed",
        description: desc,
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  }, [
    cart,
    warehouseId,
    submitting,
    payments,
    grandTotal,
    idempotencyKey,
    gstType,
    customerName,
    customerEmail,
    customerPhone,
    cartDiscType,
    cartDiscValNum,
    cartTaxRate,
    toast,
    resetIdempotencyKey,
    loadData,
  ]);

  // Keyboard shortcuts: / focuses search, Ctrl/Cmd+Enter submits invoice
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!billingActive) return;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        void submitInvoice();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [billingActive, submitInvoice]);

  function handleHoldCart() {
    if (cart.length === 0) {
      toast({ title: "Cart is empty", variant: "warning" });
      return;
    }
    const label = customerName.trim() || `Hold #${heldCarts.length + 1}`;
    const held: HeldCart = {
      id: `hold_${Date.now()}`,
      label,
      warehouseId,
      gstType,
      customerName,
      customerEmail,
      customerPhone,
      cartDiscType,
      cartDiscVal,
      cartTaxRate,
      cart,
      savedAt: new Date().toISOString(),
    };
    setHeldCarts((prev) => [held, ...prev]);
    setCart([]);
    setCustomerName("");
    setCustomerEmail("");
    setCustomerPhone("");
    setCartDiscVal("0");
    resetIdempotencyKey();
    toast({ title: `Held cart: ${label}`, description: `${held.cart.length} item(s) parked`, variant: "info" });
  }

  function handleResumeCart(held: HeldCart) {
    setWarehouseId(held.warehouseId);
    setGstType(held.gstType);
    setCustomerName(held.customerName);
    setCustomerEmail(held.customerEmail);
    setCustomerPhone(held.customerPhone);
    setCartDiscType(held.cartDiscType);
    setCartDiscVal(held.cartDiscVal);
    setCartTaxRate(held.cartTaxRate);
    setCart(held.cart);
    setHeldCarts((prev) => prev.filter((h) => h.id !== held.id));
    setBillingActive(true);
    resetIdempotencyKey();
    toast({ title: `Resumed cart: ${held.label}`, variant: "success" });
  }

  async function handleSendEmail(inv: InvoiceRecord) {
    const email = (inv.customerEmail ?? "").trim();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      toast({
        title: "Valid customer email required",
        description: `Invoice ${inv.invoiceNumber} has no valid email address.`,
        variant: "error",
      });
      return;
    }
    try {
      const res = await apiFetch<{ invoice: InvoiceRecord }>(
        `/api/v1/invoices/${inv.id}/send-email`,
        { method: "POST" }
      );
      toast({
        title: `Email sent for ${inv.invoiceNumber}`,
        description: `Dispatched GST invoice to ${email}`,
        variant: "success",
      });
      if (selectedInvoice?.id === inv.id && res.invoice) {
        setSelectedInvoice(res.invoice);
      }
      await loadData();
    } catch (err) {
      toast({
        title: "Email dispatch failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  async function handleSendWhatsapp(inv: InvoiceRecord) {
    const digits = (inv.customerPhone ?? "").replace(/[^0-9]/g, "");
    if (digits.length < 7) {
      toast({
        title: "Valid WhatsApp / phone number required",
        description: `Invoice ${inv.invoiceNumber} has no valid phone number.`,
        variant: "error",
      });
      return;
    }
    try {
      const res = await apiFetch<{ invoice: InvoiceRecord; whatsappUrl: string }>(
        `/api/v1/invoices/${inv.id}/send-whatsapp`,
        { method: "POST" }
      );
      toast({
        title: `WhatsApp dispatched for ${inv.invoiceNumber}`,
        description: `Opened invoice message for ${inv.customerPhone}`,
        variant: "success",
      });
      if (selectedInvoice?.id === inv.id && res.invoice) {
        setSelectedInvoice(res.invoice);
      }
      if (res.whatsappUrl) {
        window.open(res.whatsappUrl, "_blank", "noopener,noreferrer");
      }
      await loadData();
    } catch (err) {
      toast({
        title: "WhatsApp dispatch failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  async function handleCreateCreditNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedInvoice) return;
    const items = Object.entries(returnQtys)
      .map(([invoiceItemId, qtyStr]) => ({ invoiceItemId, quantity: Number(qtyStr) || 0 }))
      .filter((x) => x.quantity > 0);
    if (items.length === 0) {
      toast({ title: "Enter return quantity > 0 for at least one item", variant: "warning" });
      return;
    }
    setSubmittingReturn(true);
    try {
      const cn = await apiFetch<CreditNoteRecord>(
        `/api/v1/invoices/${selectedInvoice.id}/credit-notes`,
        {
          method: "POST",
          body: JSON.stringify({ reason: returnReason.trim() || "Customer return", items }),
        }
      );
      toast({
        title: `Credit Note ${cn.creditNoteNumber} issued`,
        description: `Refund ${formatCurrency(Number(cn.totalRefundAmount))} • Stock restored to ledger`,
        variant: "success",
      });
      const refreshed = await apiFetch<InvoiceRecord>(`/api/v1/invoices/${selectedInvoice.id}`);
      setSelectedInvoice(refreshed);
      setReturnMode(false);
      setReturnReason("");
      setReturnQtys({});
      await loadData();
    } catch (err) {
      toast({
        title: "Credit note failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    } finally {
      setSubmittingReturn(false);
    }
  }

  async function handleRecordSettlement(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedInvoice) return;
    const amt = Number(settleAmt) || 0;
    if (amt <= 0) {
      toast({ title: "Enter settlement amount > 0", variant: "warning" });
      return;
    }
    try {
      const updated = await apiFetch<InvoiceRecord>(
        `/api/v1/invoices/${selectedInvoice.id}/payments`,
        {
          method: "POST",
          body: JSON.stringify({
            method: settleMethod,
            amount: amt,
            referenceNote: settleNote.trim(),
          }),
        }
      );
      setSelectedInvoice(updated);
      setSettleAmt("");
      setSettleNote("");
      toast({ title: "Payment recorded", description: `Balance due: ${formatCurrency(Number(updated.balanceDue ?? 0))}`, variant: "success" });
      await loadData();
    } catch (err) {
      toast({
        title: "Payment failed",
        description: err instanceof ApiClientError ? err.message : "Error",
        variant: "error",
      });
    }
  }

  function printInvoice(inv: InvoiceRecord, format: "A4" | "THERMAL") {
    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
      toast({ title: "Allow popups to print invoice", variant: "warning" });
      return;
    }
    const items = inv.items ?? [];
    const isThermal = format === "THERMAL";
    const rowsHtml = items
      .map((it) => {
        const unit = it.unitLabel ?? (it.unitMode === "KG" ? "kg" : "unit");
        return `<tr>
          <td>${it.productName}<br/><small>${it.skuCode}${it.hsnCode ? ` | HSN ${it.hsnCode}` : ""}${it.batchNumber ? ` | Batch ${it.batchNumber}` : ""}</small></td>
          <td style="text-align:right">${Number(it.quantityDecimal)} ${unit}</td>
          <td style="text-align:right">₹${Number(it.unitPrice).toFixed(2)}</td>
          <td style="text-align:right">-₹${Number(it.discountAmount).toFixed(2)}</td>
          <td style="text-align:right">₹${Number(it.taxAmount).toFixed(2)} (${Number(it.taxRate)}%)</td>
          <td style="text-align:right"><strong>₹${Number(it.lineTotal).toFixed(2)}</strong></td>
        </tr>`;
      })
      .join("");

    const taxBreakdown =
      inv.gstType === "INTER_STATE"
        ? `<div><span>IGST:</span><span>₹${Number(inv.igstTotal ?? inv.taxTotal).toFixed(2)}</span></div>`
        : `<div><span>CGST:</span><span>₹${Number(inv.cgstTotal ?? 0).toFixed(2)}</span></div>
           <div><span>SGST:</span><span>₹${Number(inv.sgstTotal ?? 0).toFixed(2)}</span></div>`;

    win.document.write(`<!doctype html><html><head><title>${inv.invoiceNumber}</title>
      <style>
        body { font-family: ui-sans-serif, system-ui, sans-serif; color: #111; margin: ${isThermal ? "8px auto" : "24px"}; max-width: ${isThermal ? "80mm" : "800px"}; font-size: ${isThermal ? "11px" : "12px"}; }
        h1 { margin: 0 0 4px; font-size: ${isThermal ? "15px" : "20px"}; }
        table { width: 100%; border-collapse: collapse; margin-top: 12px; }
        th, td { border-bottom: 1px solid #ddd; padding: 6px 4px; text-align: left; font-variant-numeric: tabular-nums; }
        th { background: #f5f5f5; font-size: 10px; text-transform: uppercase; }
        .totals { margin-top: 14px; border-top: 2px solid #111; padding-top: 8px; }
        .totals div { display: flex; justify-content: space-between; margin: 3px 0; font-variant-numeric: tabular-nums; }
        .grand { font-size: ${isThermal ? "14px" : "16px"}; font-weight: 700; border-top: 1px solid #ccc; padding-top: 6px; margin-top: 6px; }
      </style></head><body>
      <h1>zer0ut ${inv.organizationName ? `— ${inv.organizationName}` : ""}</h1>
      <div>GST Tax Invoice: <strong>${inv.invoiceNumber}</strong></div>
      <div>Date: ${formatDateTime(inv.issuedAt ?? inv.createdAt)} | Godown: ${inv.warehouseName || "—"}</div>
      <div>Customer: ${inv.customerName} ${inv.customerPhone ? `(${inv.customerPhone})` : ""}</div>
      <table><thead><tr><th>Item / HSN</th><th style="text-align:right">Qty</th><th style="text-align:right">Rate</th><th style="text-align:right">Disc</th><th style="text-align:right">Tax</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>${rowsHtml}</tbody></table>
      <div class="totals">
        <div><span>Subtotal:</span><span>₹${Number(inv.subtotalAmount).toFixed(2)}</span></div>
        <div><span>Total Discount:</span><span>-₹${Number(inv.totalDiscount ?? 0).toFixed(2)}</span></div>
        ${taxBreakdown}
        <div class="grand"><span>Grand Total:</span><span>₹${Number(inv.grandTotal).toFixed(2)}</span></div>
        <div><span>Paid:</span><span>₹${Number(inv.paidAmount ?? inv.grandTotal).toFixed(2)}</span></div>
        <div><span>Balance Due:</span><span>₹${Number(inv.balanceDue ?? 0).toFixed(2)}</span></div>
      </div>
      <script>window.onload = () => { window.print(); };</script>
      </body></html>`);
    win.document.close();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white flex items-center gap-2">
            <ReceiptIndianRupee className="h-5 w-5 text-cyan-400" />
            Billing &amp; Customer Invoices
          </h1>
          <p className="text-xs text-zinc-400">
            Cached catalog ({products.length} SKUs{lastSyncedAt ? ` • synced ${formatDateTime(lastSyncedAt)}` : ""}) • Press <kbd className="rounded border border-[#262626] px-1">/</kbd> to search, <kbd className="rounded border border-[#262626] px-1">⌘/Ctrl+Enter</kbd> to bill
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => loadData(true)} disabled={syncingCatalog}>
            <RefreshCw className={`h-3.5 w-3.5 ${syncingCatalog ? "animate-spin" : ""}`} />
            Sync Catalog
          </Button>
          {!billingActive && (
            <Button
              size="sm"
              onClick={() => {
                setBillingActive(true);
                void loadData();
              }}
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Start Billing
            </Button>
          )}
        </div>
      </div>

      {/* Held Carts Bar */}
      {heldCarts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] px-4 py-2.5 text-xs">
          <span className="text-zinc-400 font-medium">Held Carts:</span>
          {heldCarts.map((h) => (
            <div
              key={h.id}
              className="inline-flex items-center gap-1.5 rounded border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-cyan-300"
            >
              <button type="button" onClick={() => handleResumeCart(h)} className="hover:underline font-medium">
                {h.label} ({h.cart.length})
              </button>
              <button
                type="button"
                onClick={() => setHeldCarts((prev) => prev.filter((x) => x.id !== h.id))}
                className="text-zinc-400 hover:text-rose-400"
                aria-label="Discard held cart"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {billingActive && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 cols: Unified Search/Scan + Controls + Cart */}
          <Card className="lg:col-span-2 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f1f1f] pb-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-sm font-semibold text-white">Active Cart</span>
                <Select
                  className="w-44"
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </Select>
                <Select
                  className="w-40"
                  value={gstType}
                  onChange={(e) => setGstType(e.target.value as GstType)}
                >
                  <option value="INTRA_STATE">CGST + SGST</option>
                  <option value="INTER_STATE">IGST (Inter-State)</option>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="secondary" onClick={handleHoldCart}>
                  <PauseCircle className="h-3.5 w-3.5 text-amber-400" />
                  Hold Cart
                </Button>
                <Button type="button" size="sm" variant="secondary" onClick={startBarcodeScan}>
                  <Camera className="h-3.5 w-3.5 text-cyan-400" />
                  Camera Scan
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setBillingActive(false)}>
                  Close
                </Button>
              </div>
            </div>

            {cameraActive && (
              <video
                ref={videoRef}
                className="w-full h-40 rounded-md bg-black object-cover border border-[#262626]"
              />
            )}

            {/* Single Unified Search & Scan + Spacious Controls */}
            <form
              onSubmit={handleAddSelected}
              className="space-y-4 rounded-md border border-[#1f1f1f] bg-[#000000] p-4"
            >
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Search by Product Name, SKU, HSN, or Barcode (Enter to add)
                </label>
                <div className="relative">
                  <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-2.5" />
                  <Input
                    ref={searchInputRef}
                    placeholder="Type product name, SKU code, or scan barcode..."
                    className="pl-9"
                    value={productQuery}
                    onChange={(e) => {
                      setProductQuery(e.target.value);
                      setSelectedProduct(null);
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Pricing Mode</label>
                  <Select
                    value={addUnitMode}
                    onChange={(e) => setAddUnitMode(e.target.value as "UNIT" | "KG")}
                  >
                    <option value="UNIT">Per Unit</option>
                    <option value="KG">Per Kilo (kg)</option>
                  </Select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    Qty {addUnitMode === "KG" ? "(kg)" : "(units)"}
                  </label>
                  <Input
                    type="number"
                    min={addUnitMode === "KG" ? "0.05" : "1"}
                    step={addUnitMode === "KG" ? "0.05" : "1"}
                    value={addQty}
                    onChange={(e) => setAddQty(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">FEFO Batch</label>
                  <Select
                    value={selectedBatchId}
                    onChange={(e) => setSelectedBatchId(e.target.value)}
                    disabled={batches.length === 0}
                  >
                    {batches.length === 0 ? (
                      <option value="">Auto / None</option>
                    ) : (
                      batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.batchNumber} ({b.remainingQty})
                        </option>
                      ))
                    )}
                  </Select>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Item Discount</label>
                  <div className="flex gap-2">
                    <Select
                      value={addDiscType}
                      onChange={(e) => setAddDiscType(e.target.value as "AMOUNT" | "PERCENT")}
                      className="w-20"
                    >
                      <option value="AMOUNT">₹</option>
                      <option value="PERCENT">%</option>
                    </Select>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0"
                      value={addDiscVal}
                      onChange={(e) => setAddDiscVal(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">GST (%)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder="18"
                    value={addTaxRate}
                    onChange={(e) => setAddTaxRate(e.target.value)}
                  />
                </div>
              </div>

              {/* Matching Products List */}
              <div className="max-h-52 overflow-y-auto divide-y divide-[#1f1f1f] border-t border-[#1f1f1f] pt-1">
                {catalogError ? (
                  <p className="py-4 text-center text-xs text-rose-400">{catalogError}</p>
                ) : filteredProducts.length === 0 ? (
                  <p className="py-4 text-center text-xs text-zinc-500">
                    {products.length === 0
                      ? "No products in catalog yet."
                      : "No matching products in catalog."}
                  </p>
                ) : (
                  filteredProducts.map((p) => {
                    const avail = getAvailableForWarehouse(p);
                    const isSelected = selectedProduct?.id === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => {
                          setSelectedProduct(p);
                          setProductQuery(p.name);
                        }}
                        className={`flex items-center justify-between gap-3 py-2.5 px-2 rounded cursor-pointer ${
                          isSelected ? "bg-[#111111] border border-cyan-500/30" : "hover:bg-[#0a0a0a]"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">{p.name}</div>
                          <div className="text-[11px] font-mono text-zinc-400">
                            {p.skuCode}
                            {p.hsnCode ? ` • HSN: ${p.hsnCode}` : ""}
                            {p.barcode ? ` • Barcode: ${p.barcode}` : ""} • Stock:{" "}
                            <span className={avail > 0 ? "text-emerald-400" : "text-rose-400"}>
                              {avail}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono text-xs text-zinc-200 tabular-nums">
                            {formatCurrency(Number(p.sellingPrice))}
                            {addUnitMode === "KG" ? "/kg" : ""}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={avail <= 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              const b = p.id === selectedProduct?.id
                                ? batches.find((x) => x.id === selectedBatchId) ?? batches[0]
                                : undefined;
                              addProductToCart(p, Math.max(0.01, Number(addQty) || 1), addUnitMode, b);
                            }}
                          >
                            <Plus className="h-3 w-3" />
                            Add
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </form>

            {/* Cart Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1f1f1f] text-zinc-400 uppercase">
                  <tr>
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3 text-right">Price</th>
                    <th className="py-2 pr-3">Qty &amp; Unit</th>
                    <th className="py-2 pr-3 text-right">Disc</th>
                    <th className="py-2 pr-3 text-right">GST %</th>
                    <th className="py-2 pr-3 text-right">Line Total</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1f1f1f]">
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-zinc-500">
                        Cart is empty. Search by product name, SKU, or scan a barcode above.
                      </td>
                    </tr>
                  ) : (
                    cart.map((line, idx) => {
                      const gross = line.unitPrice * line.quantity;
                      const disc =
                        line.discountType === "PERCENT"
                          ? (gross * line.discountValue) / 100
                          : Math.min(gross, line.discountValue);
                      const taxable = Math.max(0, gross - disc);
                      const total = taxable + (taxable * line.taxRate) / 100;
                      return (
                        <tr key={`${line.productId}-${line.unitMode}-${line.batchId ?? "none"}`}>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium text-white">{line.productName}</div>
                            <div className="font-mono text-[11px] text-cyan-400">
                              {line.skuCode}
                              {line.batchNumber ? ` • ${line.batchNumber}` : ""}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            {formatCurrency(line.unitPrice)}
                            {line.unitMode === "KG" ? "/kg" : ""}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-1.5">
                              <Input
                                type="number"
                                min={line.unitMode === "KG" ? "0.05" : "1"}
                                step={line.unitMode === "KG" ? "0.05" : "1"}
                                value={line.quantity}
                                onChange={(e) => {
                                  const next = Math.max(0.01, Number(e.target.value) || 0.01);
                                  if (Math.ceil(next) <= line.availableQty) {
                                    updateCartLine(idx, { quantity: next });
                                  }
                                }}
                                className="w-20 h-8 text-xs"
                              />
                              <Select
                                value={line.unitMode}
                                onChange={(e) =>
                                  updateCartLine(idx, { unitMode: e.target.value as "UNIT" | "KG" })
                                }
                                className="w-20 h-8 text-xs"
                              >
                                <option value="UNIT">unit</option>
                                <option value="KG">kg</option>
                              </Select>
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-amber-400">
                            -{formatCurrency(disc)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            {line.taxRate}%
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-white">
                            {formatCurrency(total)}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCart((prev) => prev.filter((_, i) => i !== idx));
                                resetIdempotencyKey();
                              }}
                              className="text-zinc-500 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Right col: Discounts, GST Breakdown, Split Payments, Customer */}
          <Card className="p-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitInvoice();
              }}
              className="space-y-4"
            >
              <h2 className="text-sm font-semibold text-white">Summary, GST &amp; Payment</h2>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Whole-Cart Discount</label>
                  <div className="flex gap-2">
                    <Select
                      value={cartDiscType}
                      onChange={(e) => setCartDiscType(e.target.value as "AMOUNT" | "PERCENT")}
                      className="w-24"
                    >
                      <option value="AMOUNT">₹</option>
                      <option value="PERCENT">%</option>
                    </Select>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={cartDiscVal}
                      onChange={(e) => setCartDiscVal(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Whole-Cart Tax (%)</label>
                  <Input
                    type="number"
                    min="0"
                    step="0.1"
                    value={cartTaxRate}
                    onChange={(e) => setCartTaxRate(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5 rounded-md border border-[#1f1f1f] bg-[#000000] p-3.5 text-xs tabular-nums">
                <div className="flex justify-between text-zinc-400">
                  <span>Subtotal</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between text-amber-400">
                  <span>Total Discounts</span>
                  <span>-{formatCurrency(itemDiscountTotal + cartDiscountAmount)}</span>
                </div>
                {gstType === "INTER_STATE" ? (
                  <div className="flex justify-between text-zinc-300">
                    <span>IGST</span>
                    <span>{formatCurrency(igstPreview)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-zinc-300">
                      <span>CGST</span>
                      <span>{formatCurrency(cgstPreview)}</span>
                    </div>
                    <div className="flex justify-between text-zinc-300">
                      <span>SGST</span>
                      <span>{formatCurrency(sgstPreview)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between border-t border-[#1f1f1f] pt-2 text-sm font-bold text-cyan-400">
                  <span>Grand Total</span>
                  <span>{formatCurrency(grandTotal)}</span>
                </div>
              </div>

              {/* Split / Partial Tenders */}
              <div className="space-y-2 rounded-md border border-[#1f1f1f] bg-[#000000] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-zinc-300">Payment Tenders</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPayments((prev) => [...prev, { method: "UPI", amount: "", referenceNote: "" }])
                    }
                    className="text-[11px] text-cyan-400 hover:underline"
                  >
                    + Split Tender
                  </button>
                </div>
                {payments.map((pm, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <Select
                      className="col-span-5 h-8 text-xs"
                      value={pm.method}
                      onChange={(e) =>
                        setPayments((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, method: e.target.value as TenderMethod } : x))
                        )
                      }
                    >
                      <option value="CASH">CASH</option>
                      <option value="UPI">UPI</option>
                      <option value="CARD">CARD</option>
                      <option value="BANK_TRANSFER">BANK</option>
                      <option value="CREDIT">CREDIT (Due)</option>
                    </Select>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder={idx === 0 ? String(grandTotal) : "0"}
                      value={pm.amount}
                      onChange={(e) =>
                        setPayments((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x))
                        )
                      }
                      className="col-span-6 h-8 text-xs"
                    />
                    {payments.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPayments((prev) => prev.filter((_, i) => i !== idx))}
                        className="col-span-1 text-zinc-500 hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <div className="flex justify-between pt-1 text-[11px] tabular-nums text-zinc-400">
                  <span>Paid: {formatCurrency(effectivePaid)}</span>
                  <span className={balanceDuePreview > 0 ? "text-amber-400 font-semibold" : "text-emerald-400"}>
                    Due: {formatCurrency(balanceDuePreview)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <Input
                  placeholder="Customer Name (default: Walk-in)"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
                <Input
                  type="email"
                  placeholder="Customer Email (for invoice)"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                />
                <Input
                  placeholder="WhatsApp / Phone (+91...)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>

              <Button type="submit" className="w-full" disabled={cart.length === 0 || submitting}>
                <CheckCircle2 className="h-4 w-4" />
                {submitting ? "Creating Invoice..." : "Generate Invoice & Deduct Stock"}
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* Invoices Table */}
      <Card className="overflow-hidden">
        <div className="border-b border-[#1f1f1f] px-4 py-3">
          <h2 className="text-sm font-semibold text-white">Recent Invoices</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1f1f1f] bg-[#0a0a0a] text-zinc-400 uppercase">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Purchase Date</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Tax (₹)</th>
                <th className="px-4 py-3 text-right">Grand Total (₹)</th>
                <th className="px-4 py-3 text-right">Send / View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1f1f1f]">
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                    No invoices created yet. Click &quot;Start Billing&quot; to create your first invoice.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#111111]">
                    <td className="px-4 py-3 font-mono font-semibold text-cyan-400">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInvoice(inv);
                          setReturnMode(false);
                        }}
                        className="hover:underline text-left"
                      >
                        {inv.invoiceNumber}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-zinc-400 whitespace-nowrap tabular-nums">
                      {formatDateTime(inv.issuedAt ?? inv.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-white font-medium">{inv.customerName}</div>
                      <div className="text-zinc-500">
                        {inv.customerEmail || inv.customerPhone || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          inv.paymentState === "PAID" || !inv.paymentState
                            ? "success"
                            : inv.paymentState === "PARTIAL"
                            ? "warning"
                            : "danger"
                        }
                      >
                        {inv.paymentState ?? "PAID"}
                        {Number(inv.balanceDue ?? 0) > 0 ? ` • Due ${formatCurrency(Number(inv.balanceDue))}` : ""}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-zinc-300">
                      {formatCurrency(Number(inv.taxTotal))}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-white">
                      {formatCurrency(Number(inv.grandTotal))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setSelectedInvoice(inv);
                            setReturnMode(false);
                          }}
                        >
                          <Eye className="h-3 w-3 text-cyan-400" />
                          View
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => handleSendEmail(inv)}>
                          <Mail className="h-3 w-3" />
                          {inv.emailDeliveryStatus === "SENT" ? "Sent" : inv.emailDeliveryStatus === "FAILED" ? "Retry" : "Email"}
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => handleSendWhatsapp(inv)}>
                          <MessageCircle className="h-3 w-3 text-emerald-400" />
                          {inv.whatsappDeliveryStatus === "SENT" ? "Sent" : inv.whatsappDeliveryStatus === "FAILED" ? "Retry" : "WhatsApp"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Invoice Detail, GST, Print & Sales Returns Modal */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-lg border border-[#1f1f1f] bg-[#0a0a0a] shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f1f1f] px-6 py-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="text-base font-bold tracking-tight text-white">
                    zer<span className="text-cyan-400">0</span>ut
                  </span>
                  <Badge variant="cyan">{selectedInvoice.gstType === "INTER_STATE" ? "IGST" : "CGST + SGST"}</Badge>
                  <Badge
                    variant={
                      selectedInvoice.paymentState === "PAID" || !selectedInvoice.paymentState
                        ? "success"
                        : "warning"
                    }
                  >
                    {selectedInvoice.paymentState ?? "PAID"}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs font-mono text-cyan-400">
                  {selectedInvoice.invoiceNumber}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => printInvoice(selectedInvoice, "A4")}>
                  <Printer className="h-3.5 w-3.5" />
                  Print A4
                </Button>
                <Button size="sm" variant="secondary" onClick={() => printInvoice(selectedInvoice, "THERMAL")}>
                  <Printer className="h-3.5 w-3.5 text-cyan-400" />
                  80mm Thermal
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setReturnMode((v) => !v)}
                >
                  <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                  {returnMode ? "Cancel Return" : "Return / Credit Note"}
                </Button>
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="rounded-md p-1.5 text-zinc-400 hover:bg-[#111111] hover:text-white"
                  aria-label="Close invoice details"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-5 p-6 text-xs">
              {/* Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-md border border-[#1f1f1f] bg-[#000000] p-4">
                <div>
                  <div className="text-zinc-500 uppercase text-[10px]">Purchase Date</div>
                  <div className="mt-1 font-medium text-white tabular-nums">
                    {formatDateTime(selectedInvoice.issuedAt ?? selectedInvoice.createdAt)}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 uppercase text-[10px]">Warehouse / Godown</div>
                  <div className="mt-1 font-medium text-white">
                    {selectedInvoice.warehouseName || "—"}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-500 uppercase text-[10px]">Customer</div>
                  <div className="mt-1 font-medium text-white">{selectedInvoice.customerName}</div>
                  <div className="text-zinc-400">
                    {selectedInvoice.customerEmail || "No email"} • {selectedInvoice.customerPhone || "No phone"}
                  </div>
                </div>
              </div>

              {/* Line Items */}
              <div className="overflow-x-auto rounded-md border border-[#1f1f1f]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#1f1f1f] bg-[#000000] text-zinc-400 uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Product / HSN / Batch</th>
                      <th className="px-3 py-2.5 text-right">Qty</th>
                      <th className="px-3 py-2.5 text-right">Rate</th>
                      <th className="px-3 py-2.5 text-right">Disc</th>
                      <th className="px-3 py-2.5 text-right">GST</th>
                      <th className="px-3 py-2.5 text-right">Line Total</th>
                      {returnMode && <th className="px-3 py-2.5 text-right">Return Qty</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1f1f1f]">
                    {(selectedInvoice.items ?? []).map((item) => {
                      const unitLbl = item.unitLabel ?? (item.unitMode === "KG" ? "kg" : "unit");
                      return (
                        <tr key={item.id} className="hover:bg-[#111111]">
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-white">{item.productName}</div>
                            <div className="text-[11px] font-mono text-zinc-500">
                              {item.skuCode}
                              {item.hsnCode ? ` • HSN ${item.hsnCode}` : ""}
                              {item.batchNumber ? ` • Batch ${item.batchNumber}` : ""}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-200">
                            {Number(item.quantityDecimal)} {unitLbl}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">
                            {formatCurrency(Number(item.unitPrice))}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-amber-400">
                            -{formatCurrency(Number(item.discountAmount))}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-300">
                            {Number(item.taxRate)}% ({formatCurrency(Number(item.taxAmount))})
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-white">
                            {formatCurrency(Number(item.lineTotal))}
                          </td>
                          {returnMode && (
                            <td className="px-3 py-2.5 text-right">
                              <Input
                                type="number"
                                min="0"
                                max={Number(item.quantityDecimal)}
                                step={item.unitMode === "KG" ? "0.05" : "1"}
                                placeholder="0"
                                value={returnQtys[item.id] ?? ""}
                                onChange={(e) =>
                                  setReturnQtys((prev) => ({ ...prev, [item.id]: e.target.value }))
                                }
                                className="w-20 h-7 text-xs ml-auto"
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {returnMode && (
                <form
                  onSubmit={handleCreateCreditNote}
                  className="flex flex-col sm:flex-row gap-3 items-end rounded-md border border-amber-500/30 bg-amber-500/5 p-4"
                >
                  <div className="flex-1 w-full">
                    <label className="block text-xs text-amber-300 mb-1">Return Reason</label>
                    <Input
                      placeholder="Damaged packaging, customer exchange..."
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={submittingReturn}>
                    {submittingReturn ? "Issuing..." : "Issue Credit Note & Restore Stock"}
                  </Button>
                </form>
              )}

              {/* Payments, Credit Notes & Totals */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-3">
                  <div className="space-y-2 rounded-md border border-[#1f1f1f] bg-[#000000] p-4">
                    <div className="text-zinc-400 font-medium">Async Delivery Status</div>
                    <div className="flex flex-wrap gap-2">
                      <Badge variant={selectedInvoice.emailDeliveryStatus === "SENT" ? "success" : selectedInvoice.emailDeliveryStatus === "FAILED" ? "danger" : "default"}>
                        Email: {selectedInvoice.emailDeliveryStatus ?? "PENDING"}
                      </Badge>
                      <Badge variant={selectedInvoice.whatsappDeliveryStatus === "SENT" ? "success" : selectedInvoice.whatsappDeliveryStatus === "FAILED" ? "danger" : "default"}>
                        WhatsApp: {selectedInvoice.whatsappDeliveryStatus ?? "PENDING"}
                      </Badge>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Button size="sm" variant="secondary" onClick={() => handleSendEmail(selectedInvoice)}>
                        <Mail className="h-3.5 w-3.5" />
                        Send / Retry Email
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => handleSendWhatsapp(selectedInvoice)}>
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                        Send / Retry WhatsApp
                      </Button>
                    </div>
                  </div>

                  {Number(selectedInvoice.balanceDue ?? 0) > 0 && (
                    <form
                      onSubmit={handleRecordSettlement}
                      className="space-y-2 rounded-md border border-[#1f1f1f] bg-[#000000] p-4"
                    >
                      <div className="font-medium text-amber-300">
                        Settle Due Balance ({formatCurrency(Number(selectedInvoice.balanceDue))})
                      </div>
                      <div className="flex gap-2">
                        <Select
                          value={settleMethod}
                          onChange={(e) => setSettleMethod(e.target.value as TenderMethod)}
                          className="w-28"
                        >
                          <option value="UPI">UPI</option>
                          <option value="CASH">CASH</option>
                          <option value="CARD">CARD</option>
                          <option value="BANK_TRANSFER">BANK</option>
                        </Select>
                        <Input
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="Amount"
                          value={settleAmt}
                          onChange={(e) => setSettleAmt(e.target.value)}
                        />
                        <Button type="submit" size="sm">Record</Button>
                      </div>
                      <Input
                        placeholder="Reference / UTR note (optional)"
                        value={settleNote}
                        onChange={(e) => setSettleNote(e.target.value)}
                      />
                    </form>
                  )}

                  {(selectedInvoice.creditNotes ?? []).length > 0 && (
                    <div className="space-y-1.5 rounded-md border border-[#1f1f1f] bg-[#000000] p-4">
                      <div className="font-medium text-zinc-300">Issued Credit Notes</div>
                      {selectedInvoice.creditNotes!.map((cn) => (
                        <div key={cn.id} className="flex justify-between text-[11px] text-amber-300 tabular-nums">
                          <span>{cn.creditNoteNumber} ({cn.reason})</span>
                          <span>-{formatCurrency(Number(cn.totalRefundAmount))}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 rounded-md border border-[#1f1f1f] bg-[#000000] p-4 tabular-nums">
                  <div className="flex justify-between text-zinc-400">
                    <span>Subtotal</span>
                    <span>{formatCurrency(Number(selectedInvoice.subtotalAmount))}</span>
                  </div>
                  <div className="flex justify-between text-amber-400">
                    <span>Total Savings</span>
                    <span>
                      -{formatCurrency(Number(selectedInvoice.totalDiscount ?? Number(selectedInvoice.itemDiscountTotal) + Number(selectedInvoice.cartDiscountAmount)))}
                    </span>
                  </div>
                  {selectedInvoice.gstType === "INTER_STATE" ? (
                    <div className="flex justify-between text-zinc-300">
                      <span>IGST</span>
                      <span>{formatCurrency(Number(selectedInvoice.igstTotal ?? selectedInvoice.taxTotal))}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between text-zinc-300">
                        <span>CGST</span>
                        <span>{formatCurrency(Number(selectedInvoice.cgstTotal ?? 0))}</span>
                      </div>
                      <div className="flex justify-between text-zinc-300">
                        <span>SGST</span>
                        <span>{formatCurrency(Number(selectedInvoice.sgstTotal ?? 0))}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between border-t border-[#1f1f1f] pt-2 text-sm font-bold text-cyan-400">
                    <span>Grand Total</span>
                    <span>{formatCurrency(Number(selectedInvoice.grandTotal))}</span>
                  </div>
                  <div className="flex justify-between text-emerald-400 pt-1">
                    <span>Paid Amount</span>
                    <span>{formatCurrency(Number(selectedInvoice.paidAmount ?? selectedInvoice.grandTotal))}</span>
                  </div>
                  <div className="flex justify-between text-amber-400">
                    <span>Balance Due</span>
                    <span>{formatCurrency(Number(selectedInvoice.balanceDue ?? 0))}</span>
                  </div>
                  {(selectedInvoice.payments ?? []).length > 0 && (
                    <div className="border-t border-[#1f1f1f] pt-2 mt-2 space-y-1 text-[11px] text-zinc-400">
                      {selectedInvoice.payments!.map((pm) => (
                        <div key={pm.id} className="flex justify-between">
                          <span>{pm.method}{pm.referenceNote ? ` (${pm.referenceNote})` : ""}</span>
                          <span>{formatCurrency(Number(pm.amount))}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
