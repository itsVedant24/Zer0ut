package io.zer0ut.backend.billing;

import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.catalog.ProductRepository;
import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.RealtimeEventPublisher;
import io.zer0ut.backend.inventory.InventoryBatch;
import io.zer0ut.backend.inventory.InventoryBatchRepository;
import io.zer0ut.backend.inventory.LedgerEventType;
import io.zer0ut.backend.inventory.LedgerService;
import io.zer0ut.backend.organization.Organization;
import io.zer0ut.backend.organization.OrganizationRepository;
import io.zer0ut.backend.warehouse.Warehouse;
import io.zer0ut.backend.warehouse.WarehouseRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class BillingService {

    private static final Logger log = LoggerFactory.getLogger(BillingService.class);
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final DateTimeFormatter IST_FORMATTER =
            DateTimeFormatter.ofPattern("dd MMM yyyy, hh:mm a").withZone(ZoneId.of("Asia/Kolkata"));

    private final InvoiceRepository invoiceRepository;
    private final InvoiceItemRepository invoiceItemRepository;
    private final InvoicePaymentRepository paymentRepository;
    private final CreditNoteRepository creditNoteRepository;
    private final CreditNoteItemRepository creditNoteItemRepository;
    private final ProductRepository productRepository;
    private final WarehouseRepository warehouseRepository;
    private final OrganizationRepository organizationRepository;
    private final InventoryBatchRepository batchRepository;
    private final LedgerService ledgerService;
    private final RealtimeEventPublisher eventPublisher;

    public BillingService(
            InvoiceRepository invoiceRepository,
            InvoiceItemRepository invoiceItemRepository,
            InvoicePaymentRepository paymentRepository,
            CreditNoteRepository creditNoteRepository,
            CreditNoteItemRepository creditNoteItemRepository,
            ProductRepository productRepository,
            WarehouseRepository warehouseRepository,
            OrganizationRepository organizationRepository,
            InventoryBatchRepository batchRepository,
            LedgerService ledgerService,
            RealtimeEventPublisher eventPublisher
    ) {
        this.invoiceRepository = invoiceRepository;
        this.invoiceItemRepository = invoiceItemRepository;
        this.paymentRepository = paymentRepository;
        this.creditNoteRepository = creditNoteRepository;
        this.creditNoteItemRepository = creditNoteItemRepository;
        this.productRepository = productRepository;
        this.warehouseRepository = warehouseRepository;
        this.organizationRepository = organizationRepository;
        this.batchRepository = batchRepository;
        this.ledgerService = ledgerService;
        this.eventPublisher = eventPublisher;
    }

    public record CartLineInput(
            String productId,
            String skuCode,
            BigDecimal quantity,
            String unitMode,
            String batchId,
            Invoice.DiscountType discountType,
            BigDecimal discountValue,
            BigDecimal taxRate
    ) {}

    public record PaymentInput(
            InvoicePayment.TenderMethod method,
            BigDecimal amount,
            String referenceNote
    ) {}

    public record CreateInvoiceCommand(
            String organizationId,
            String warehouseId,
            String idempotencyKey,
            Invoice.GstType gstType,
            String customerName,
            String customerEmail,
            String customerPhone,
            Invoice.DiscountType cartDiscountType,
            BigDecimal cartDiscountValue,
            BigDecimal cartTaxRate,
            List<CartLineInput> items,
            List<PaymentInput> payments,
            String actorUserId
    ) {}

    public record ReturnLineInput(
            String invoiceItemId,
            BigDecimal quantity
    ) {}

    public record CreateCreditNoteCommand(
            String organizationId,
            String invoiceId,
            String reason,
            List<ReturnLineInput> items,
            String actorUserId
    ) {}

    public record CreditNoteFull(CreditNote creditNote, List<CreditNoteItem> items) {}

    public record InvoiceFull(
            Invoice invoice,
            List<InvoiceItem> items,
            List<InvoicePayment> payments,
            List<CreditNoteFull> creditNotes
    ) {}

    @Transactional
    public InvoiceFull createInvoice(CreateInvoiceCommand cmd) {
        String idemKey = cmd.idempotencyKey() != null && !cmd.idempotencyKey().isBlank()
                ? cmd.idempotencyKey().trim() : null;
        if (idemKey != null) {
            Optional<Invoice> existing = invoiceRepository.findByOrganizationIdAndIdempotencyKey(cmd.organizationId(), idemKey);
            if (existing.isPresent()) {
                return loadFullInvoice(existing.get());
            }
        }

        if (cmd.items() == null || cmd.items().isEmpty()) {
            throw ApiException.badRequest("Cart must contain at least one item");
        }

        Warehouse warehouse = warehouseRepository.findByIdAndOrganizationId(cmd.warehouseId(), cmd.organizationId())
                .orElseThrow(() -> ApiException.notFound("Warehouse not found"));
        String orgName = organizationRepository.findById(cmd.organizationId())
                .map(Organization::getName)
                .filter(n -> !n.isBlank())
                .orElse("zer0ut");

        long seq = invoiceRepository.countByOrganizationId(cmd.organizationId()) + 1;
        String invoiceNumber = String.format("INV-%05d", seq);
        Instant now = Instant.now();
        Invoice.GstType gstType = cmd.gstType() != null ? cmd.gstType() : Invoice.GstType.INTRA_STATE;

        Invoice invoice = new Invoice();
        invoice.setOrganizationId(cmd.organizationId());
        invoice.setOrganizationName(orgName);
        invoice.setWarehouseId(warehouse.getId());
        invoice.setWarehouseName(warehouse.getName());
        invoice.setInvoiceNumber(invoiceNumber);
        invoice.setIdempotencyKey(idemKey);
        invoice.setGstType(gstType);
        invoice.setCustomerName(cmd.customerName() != null && !cmd.customerName().isBlank()
                ? cmd.customerName().trim() : "Walk-in");
        invoice.setCustomerEmail(cmd.customerEmail() != null ? cmd.customerEmail().trim() : "");
        invoice.setCustomerPhone(cmd.customerPhone() != null ? cmd.customerPhone().trim() : "");
        invoice.setCartDiscountType(cmd.cartDiscountType() != null ? cmd.cartDiscountType() : Invoice.DiscountType.AMOUNT);
        invoice.setCartDiscountValue(cmd.cartDiscountValue() != null ? cmd.cartDiscountValue().max(BigDecimal.ZERO) : BigDecimal.ZERO);
        invoice.setCartTaxRate(cmd.cartTaxRate() != null ? cmd.cartTaxRate().max(BigDecimal.ZERO) : BigDecimal.ZERO);
        invoice.setCreatedBy(cmd.actorUserId());
        invoice.setStatus(Invoice.Status.PAID);
        invoice.setDeliveryStatus(Invoice.DeliveryStatus.NOT_SENT);
        invoice.setEmailDeliveryStatus(Invoice.ChannelDeliveryStatus.PENDING);
        invoice.setWhatsappDeliveryStatus(Invoice.ChannelDeliveryStatus.PENDING);
        invoice.setIssuedAt(now);

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal itemDiscountTotal = BigDecimal.ZERO;
        BigDecimal itemTaxTotal = BigDecimal.ZERO;
        BigDecimal itemCgstTotal = BigDecimal.ZERO;
        BigDecimal itemSgstTotal = BigDecimal.ZERO;
        BigDecimal itemIgstTotal = BigDecimal.ZERO;
        BigDecimal afterItemDiscountTotal = BigDecimal.ZERO;

        List<InvoiceItem> lineEntities = new ArrayList<>();

        for (CartLineInput line : cmd.items()) {
            BigDecimal qtyDec = line.quantity() != null ? line.quantity() : BigDecimal.ZERO;
            if (qtyDec.compareTo(BigDecimal.ZERO) <= 0) {
                throw ApiException.badRequest("Item quantity must be > 0");
            }
            int ledgerQty = Math.max(1, (int) Math.ceil(qtyDec.doubleValue()));
            String unitMode = "KG".equalsIgnoreCase(line.unitMode()) || "PER_KILO".equalsIgnoreCase(line.unitMode())
                    ? "KG" : "UNIT";
            String unitLabel = "KG".equals(unitMode) ? "kg" : "unit";
            Product product = resolveProduct(cmd.organizationId(), line.productId(), line.skuCode());

            // Resolve batch (explicit or FEFO suggestion for expiry-tracked products)
            InventoryBatch selectedBatch = resolveBatchForLine(cmd.organizationId(), product, warehouse.getId(), line.batchId());

            // Deduct stock atomically via append-only SALE ledger event
            ledgerService.recordLedgerEvent(new LedgerService.RecordEventCommand(
                    cmd.organizationId(),
                    product.getId(),
                    warehouse.getId(),
                    LedgerEventType.SALE,
                    -ledgerQty,
                    selectedBatch != null ? selectedBatch.getId() : null,
                    null,
                    null,
                    "INVOICE",
                    invoiceNumber,
                    "Billed on " + invoiceNumber + " (" + qtyDec.stripTrailingZeros().toPlainString() + " " + unitLabel + ")",
                    cmd.actorUserId(),
                    false
            ));

            BigDecimal gross = product.getSellingPrice().multiply(qtyDec);
            Invoice.DiscountType dType = line.discountType() != null ? line.discountType() : Invoice.DiscountType.AMOUNT;
            BigDecimal dVal = line.discountValue() != null ? line.discountValue().max(BigDecimal.ZERO) : BigDecimal.ZERO;

            BigDecimal discountAmt = dType == Invoice.DiscountType.PERCENT
                    ? gross.multiply(dVal).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP)
                    : dVal.min(gross);

            BigDecimal taxable = gross.subtract(discountAmt).max(BigDecimal.ZERO);
            BigDecimal tRate = line.taxRate() != null ? line.taxRate().max(BigDecimal.ZERO) : BigDecimal.ZERO;
            BigDecimal lineTax = taxable.multiply(tRate).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            BigDecimal lineCgst = BigDecimal.ZERO;
            BigDecimal lineSgst = BigDecimal.ZERO;
            BigDecimal lineIgst = BigDecimal.ZERO;
            if (gstType == Invoice.GstType.INTER_STATE) {
                lineIgst = lineTax;
            } else {
                lineCgst = lineTax.divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);
                lineSgst = lineTax.subtract(lineCgst);
            }
            BigDecimal lineTotal = taxable.add(lineTax);

            subtotal = subtotal.add(gross);
            itemDiscountTotal = itemDiscountTotal.add(discountAmt);
            afterItemDiscountTotal = afterItemDiscountTotal.add(taxable);
            itemTaxTotal = itemTaxTotal.add(lineTax);
            itemCgstTotal = itemCgstTotal.add(lineCgst);
            itemSgstTotal = itemSgstTotal.add(lineSgst);
            itemIgstTotal = itemIgstTotal.add(lineIgst);

            InvoiceItem item = new InvoiceItem();
            item.setOrganizationId(cmd.organizationId());
            item.setProductId(product.getId());
            item.setSkuCode(product.getSkuCode());
            item.setProductName(product.getName());
            item.setHsnCode(product.getHsnCode() != null ? product.getHsnCode() : "");
            item.setBatchId(selectedBatch != null ? selectedBatch.getId() : null);
            item.setBatchNumber(selectedBatch != null ? selectedBatch.getBatchNumber() : "");
            item.setQuantity(ledgerQty);
            item.setUnitMode(unitMode);
            item.setUnitLabel(unitLabel);
            item.setQuantityDecimal(qtyDec.setScale(3, RoundingMode.HALF_UP));
            item.setUnitPrice(product.getSellingPrice());
            item.setLineGross(gross.setScale(2, RoundingMode.HALF_UP));
            item.setDiscountType(dType);
            item.setDiscountValue(dVal);
            item.setDiscountAmount(discountAmt.setScale(2, RoundingMode.HALF_UP));
            item.setTaxRate(tRate.setScale(2, RoundingMode.HALF_UP));
            item.setTaxAmount(lineTax.setScale(2, RoundingMode.HALF_UP));
            item.setCgstAmount(lineCgst.setScale(2, RoundingMode.HALF_UP));
            item.setSgstAmount(lineSgst.setScale(2, RoundingMode.HALF_UP));
            item.setIgstAmount(lineIgst.setScale(2, RoundingMode.HALF_UP));
            item.setLineTotal(lineTotal.setScale(2, RoundingMode.HALF_UP));
            lineEntities.add(item);
        }

        BigDecimal cartDiscAmt = invoice.getCartDiscountType() == Invoice.DiscountType.PERCENT
                ? afterItemDiscountTotal.multiply(invoice.getCartDiscountValue()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP)
                : invoice.getCartDiscountValue().min(afterItemDiscountTotal);

        BigDecimal cartTaxable = afterItemDiscountTotal.subtract(cartDiscAmt).max(BigDecimal.ZERO);
        BigDecimal cartTaxAmt = cartTaxable.multiply(invoice.getCartTaxRate()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
        BigDecimal cartCgst = BigDecimal.ZERO;
        BigDecimal cartSgst = BigDecimal.ZERO;
        BigDecimal cartIgst = BigDecimal.ZERO;
        if (gstType == Invoice.GstType.INTER_STATE) {
            cartIgst = cartTaxAmt;
        } else {
            cartCgst = cartTaxAmt.divide(BigDecimal.valueOf(2), 2, RoundingMode.HALF_UP);
            cartSgst = cartTaxAmt.subtract(cartCgst);
        }

        BigDecimal totalTax = itemTaxTotal.add(cartTaxAmt).setScale(2, RoundingMode.HALF_UP);
        BigDecimal grandTotal = cartTaxable.add(totalTax).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalDiscount = itemDiscountTotal.add(cartDiscAmt).setScale(2, RoundingMode.HALF_UP);

        invoice.setSubtotalAmount(subtotal.setScale(2, RoundingMode.HALF_UP));
        invoice.setItemDiscountTotal(itemDiscountTotal.setScale(2, RoundingMode.HALF_UP));
        invoice.setCartDiscountAmount(cartDiscAmt.setScale(2, RoundingMode.HALF_UP));
        invoice.setTotalDiscount(totalDiscount);
        invoice.setTaxableAmount(cartTaxable.setScale(2, RoundingMode.HALF_UP));
        invoice.setTaxTotal(totalTax);
        invoice.setCgstTotal(itemCgstTotal.add(cartCgst).setScale(2, RoundingMode.HALF_UP));
        invoice.setSgstTotal(itemSgstTotal.add(cartSgst).setScale(2, RoundingMode.HALF_UP));
        invoice.setIgstTotal(itemIgstTotal.add(cartIgst).setScale(2, RoundingMode.HALF_UP));
        invoice.setGrandTotal(grandTotal);

        // Multi-tender payment calculation
        List<PaymentInput> inputPayments = (cmd.payments() != null && !cmd.payments().isEmpty())
                ? cmd.payments()
                : List.of(new PaymentInput(InvoicePayment.TenderMethod.CASH, grandTotal, "Counter cash"));

        BigDecimal paidAmt = BigDecimal.ZERO;
        List<InvoicePayment> paymentEntities = new ArrayList<>();
        for (PaymentInput pIn : inputPayments) {
            BigDecimal amt = pIn.amount() != null ? pIn.amount().max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
            if (amt.compareTo(BigDecimal.ZERO) <= 0) continue;
            InvoicePayment.TenderMethod method = pIn.method() != null ? pIn.method() : InvoicePayment.TenderMethod.CASH;
            if (method != InvoicePayment.TenderMethod.CREDIT) {
                paidAmt = paidAmt.add(amt);
            }
            InvoicePayment ip = new InvoicePayment();
            ip.setOrganizationId(cmd.organizationId());
            ip.setTenderMethod(method);
            ip.setAmount(amt);
            ip.setReferenceNote(pIn.referenceNote() != null ? pIn.referenceNote().trim() : "");
            paymentEntities.add(ip);
        }
        if (paidAmt.compareTo(grandTotal) > 0) {
            paidAmt = grandTotal;
        }
        BigDecimal balanceDue = grandTotal.subtract(paidAmt).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        Invoice.PaymentState pState = balanceDue.compareTo(BigDecimal.ZERO) == 0
                ? Invoice.PaymentState.PAID
                : (paidAmt.compareTo(BigDecimal.ZERO) > 0 ? Invoice.PaymentState.PARTIAL : Invoice.PaymentState.CREDIT);
        invoice.setPaidAmount(paidAmt.setScale(2, RoundingMode.HALF_UP));
        invoice.setBalanceDue(balanceDue);
        invoice.setPaymentState(pState);

        Invoice saved = invoiceRepository.save(invoice);
        for (InvoiceItem item : lineEntities) {
            item.setInvoice(saved);
        }
        List<InvoiceItem> savedItems = invoiceItemRepository.saveAll(lineEntities);
        for (InvoicePayment ip : paymentEntities) {
            ip.setInvoice(saved);
        }
        List<InvoicePayment> savedPayments = paymentRepository.saveAll(paymentEntities);

        eventPublisher.publish(cmd.organizationId(), "INVOICE_CREATED",
                "Invoice " + invoiceNumber + " created",
                "Total ₹" + grandTotal + " (" + pState + ") for " + saved.getCustomerName());
        return new InvoiceFull(saved, savedItems, savedPayments, List.of());
    }

    @Transactional
    public InvoiceFull recordAdditionalPayment(String orgId, String invoiceId, PaymentInput paymentIn) {
        Invoice inv = invoiceRepository.findByIdAndOrganizationId(invoiceId, orgId)
                .orElseThrow(() -> ApiException.notFound("Invoice not found"));
        BigDecimal amt = paymentIn.amount() != null ? paymentIn.amount().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        if (amt.compareTo(BigDecimal.ZERO) <= 0) {
            throw ApiException.badRequest("Payment amount must be > 0");
        }
        InvoicePayment.TenderMethod method = paymentIn.method() != null ? paymentIn.method() : InvoicePayment.TenderMethod.CASH;
        if (method == InvoicePayment.TenderMethod.CREDIT) {
            throw ApiException.badRequest("Additional settlement cannot use CREDIT tender");
        }
        BigDecimal applied = amt.min(inv.getBalanceDue());
        if (applied.compareTo(BigDecimal.ZERO) <= 0) {
            throw ApiException.badRequest("Invoice has no remaining balance due");
        }

        InvoicePayment ip = new InvoicePayment();
        ip.setOrganizationId(orgId);
        ip.setInvoice(inv);
        ip.setTenderMethod(method);
        ip.setAmount(applied);
        ip.setReferenceNote(paymentIn.referenceNote() != null ? paymentIn.referenceNote().trim() : "");
        paymentRepository.save(ip);

        BigDecimal nextPaid = inv.getPaidAmount().add(applied).setScale(2, RoundingMode.HALF_UP);
        BigDecimal nextDue = inv.getGrandTotal().subtract(nextPaid).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        inv.setPaidAmount(nextPaid);
        inv.setBalanceDue(nextDue);
        inv.setPaymentState(nextDue.compareTo(BigDecimal.ZERO) == 0 ? Invoice.PaymentState.PAID : Invoice.PaymentState.PARTIAL);
        invoiceRepository.save(inv);
        return loadFullInvoice(inv);
    }

    @Transactional
    public CreditNoteFull createCreditNote(CreateCreditNoteCommand cmd) {
        Invoice inv = invoiceRepository.findByIdAndOrganizationId(cmd.invoiceId(), cmd.organizationId())
                .orElseThrow(() -> ApiException.notFound("Invoice not found"));
        if (cmd.items() == null || cmd.items().isEmpty()) {
            throw ApiException.badRequest("Select at least one item to return");
        }

        List<InvoiceItem> invItems = invoiceItemRepository.findByInvoiceIdIn(List.of(inv.getId()));
        Map<String, InvoiceItem> itemById = new HashMap<>();
        for (InvoiceItem it : invItems) {
            itemById.put(it.getId(), it);
        }

        List<String> invItemIds = invItems.stream().map(InvoiceItem::getId).toList();
        Map<String, BigDecimal> alreadyReturnedByItem = new HashMap<>();
        if (!invItemIds.isEmpty()) {
            for (CreditNoteItem cni : creditNoteItemRepository.findByInvoiceItemIdIn(invItemIds)) {
                alreadyReturnedByItem.merge(cni.getInvoiceItemId(), cni.getQuantityDecimal(), BigDecimal::add);
            }
        }

        long seq = creditNoteRepository.countByOrganizationId(cmd.organizationId()) + 1;
        String cnNumber = String.format("CN-%05d", seq);

        CreditNote cn = new CreditNote();
        cn.setOrganizationId(cmd.organizationId());
        cn.setInvoiceId(inv.getId());
        cn.setCreditNoteNumber(cnNumber);
        cn.setReason(cmd.reason() != null && !cmd.reason().isBlank() ? cmd.reason().trim() : "Customer return");
        cn.setCreatedBy(cmd.actorUserId());

        BigDecimal totalRefund = BigDecimal.ZERO;
        List<CreditNoteItem> cnItems = new ArrayList<>();

        for (ReturnLineInput rLine : cmd.items()) {
            InvoiceItem orig = itemById.get(rLine.invoiceItemId());
            if (orig == null) {
                throw ApiException.badRequest("Invoice item not found: " + rLine.invoiceItemId());
            }
            BigDecimal retQty = rLine.quantity() != null ? rLine.quantity().setScale(3, RoundingMode.HALF_UP) : BigDecimal.ZERO;
            if (retQty.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }
            BigDecimal returnedSoFar = alreadyReturnedByItem.getOrDefault(orig.getId(), BigDecimal.ZERO);
            BigDecimal maxReturnable = orig.getQuantityDecimal().subtract(returnedSoFar);
            if (retQty.compareTo(maxReturnable) > 0) {
                throw ApiException.badRequest("Return quantity for " + orig.getProductName()
                        + " exceeds remaining returnable qty (" + maxReturnable.stripTrailingZeros().toPlainString() + ")");
            }

            int ledgerRestoreQty = Math.max(1, (int) Math.ceil(retQty.doubleValue()));
            ledgerService.recordLedgerEvent(new LedgerService.RecordEventCommand(
                    cmd.organizationId(),
                    orig.getProductId(),
                    inv.getWarehouseId(),
                    LedgerEventType.RETURN,
                    ledgerRestoreQty,
                    orig.getBatchId(),
                    null,
                    null,
                    "CREDIT_NOTE",
                    cnNumber,
                    "Return against " + inv.getInvoiceNumber() + " (" + cnNumber + ")",
                    cmd.actorUserId(),
                    false
            ));

            BigDecimal ratio = orig.getQuantityDecimal().compareTo(BigDecimal.ZERO) > 0
                    ? retQty.divide(orig.getQuantityDecimal(), 6, RoundingMode.HALF_UP)
                    : BigDecimal.ONE;
            BigDecimal lineRefund = orig.getLineTotal().multiply(ratio).setScale(2, RoundingMode.HALF_UP);
            totalRefund = totalRefund.add(lineRefund);

            CreditNoteItem cni = new CreditNoteItem();
            cni.setOrganizationId(cmd.organizationId());
            cni.setInvoiceItemId(orig.getId());
            cni.setProductId(orig.getProductId());
            cni.setSkuCode(orig.getSkuCode());
            cni.setProductName(orig.getProductName());
            cni.setQuantityDecimal(retQty);
            cni.setUnitLabel(orig.getUnitLabel());
            cni.setRefundAmount(lineRefund);
            cnItems.add(cni);
        }

        if (cnItems.isEmpty()) {
            throw ApiException.badRequest("Return quantity must be > 0 for at least one item");
        }

        cn.setTotalRefundAmount(totalRefund.setScale(2, RoundingMode.HALF_UP));
        CreditNote savedCn = creditNoteRepository.save(cn);
        for (CreditNoteItem cni : cnItems) {
            cni.setCreditNote(savedCn);
        }
        List<CreditNoteItem> savedItems = creditNoteItemRepository.saveAll(cnItems);

        eventPublisher.publish(cmd.organizationId(), "CREDIT_NOTE_CREATED",
                "Credit Note " + cnNumber + " issued",
                "Refund ₹" + savedCn.getTotalRefundAmount() + " against " + inv.getInvoiceNumber());
        return new CreditNoteFull(savedCn, savedItems);
    }

    @Transactional
    public Map<String, Object> markEmailSent(String orgId, String invoiceId) {
        Invoice inv = invoiceRepository.findByIdAndOrganizationId(invoiceId, orgId)
                .orElseThrow(() -> ApiException.notFound("Invoice not found"));
        String email = inv.getCustomerEmail() != null ? inv.getCustomerEmail().trim() : "";
        if (email.isBlank() || !EMAIL_PATTERN.matcher(email).matches()) {
            inv.setEmailDeliveryStatus(Invoice.ChannelDeliveryStatus.FAILED);
            invoiceRepository.save(inv);
            throw ApiException.badRequest("Valid customer email is required to send invoice");
        }
        List<InvoiceItem> items = invoiceItemRepository.findByInvoiceIdIn(List.of(inv.getId()));
        inv.setEmailSentAt(Instant.now());
        inv.setEmailDeliveryStatus(Invoice.ChannelDeliveryStatus.SENT);
        inv.setDeliveryStatus(inv.getWhatsappSentAt() != null
                ? Invoice.DeliveryStatus.SENT_BOTH
                : Invoice.DeliveryStatus.EMAIL_SENT);
        inv = invoiceRepository.save(inv);

        String subject = "zer0ut GST Invoice " + inv.getInvoiceNumber() + " — ₹" + inv.getGrandTotal();
        String body = formatInvoiceSummary(inv, items);
        log.info("invoice_email_dispatched org={} invoiceNumber={} email={}",
                orgId, inv.getInvoiceNumber(), email);
        return Map.of(
                "invoiceFull", loadFullInvoice(inv),
                "emailSubject", subject,
                "emailBody", body
        );
    }

    @Transactional
    public Map<String, Object> markWhatsappSent(String orgId, String invoiceId) {
        Invoice inv = invoiceRepository.findByIdAndOrganizationId(invoiceId, orgId)
                .orElseThrow(() -> ApiException.notFound("Invoice not found"));
        String phone = inv.getCustomerPhone() != null ? inv.getCustomerPhone().trim() : "";
        String digits = phone.replaceAll("[^0-9]", "");
        if (digits.length() < 7) {
            inv.setWhatsappDeliveryStatus(Invoice.ChannelDeliveryStatus.FAILED);
            invoiceRepository.save(inv);
            throw ApiException.badRequest("Valid customer WhatsApp/phone number is required");
        }
        List<InvoiceItem> items = invoiceItemRepository.findByInvoiceIdIn(List.of(inv.getId()));
        inv.setWhatsappSentAt(Instant.now());
        inv.setWhatsappDeliveryStatus(Invoice.ChannelDeliveryStatus.SENT);
        inv.setDeliveryStatus(inv.getEmailSentAt() != null
                ? Invoice.DeliveryStatus.SENT_BOTH
                : Invoice.DeliveryStatus.WHATSAPP_SENT);
        inv = invoiceRepository.save(inv);

        String msg = formatInvoiceSummary(inv, items);
        String waLink = "https://wa.me/" + digits + "?text=" + URLEncoder.encode(msg, StandardCharsets.UTF_8);

        log.info("invoice_whatsapp_dispatched org={} invoiceNumber={} phone={}",
                orgId, inv.getInvoiceNumber(), phone);
        return Map.of(
                "invoiceFull", loadFullInvoice(inv),
                "whatsappUrl", waLink,
                "message", msg
        );
    }

    @Transactional(readOnly = true)
    public InvoiceFull loadFullInvoice(Invoice inv) {
        List<InvoiceItem> items = invoiceItemRepository.findByInvoiceIdIn(List.of(inv.getId()));
        List<InvoicePayment> payments = paymentRepository.findByInvoiceIdIn(List.of(inv.getId()));
        List<CreditNote> notes = creditNoteRepository.findByInvoiceIdInOrderByCreatedAtDesc(List.of(inv.getId()));
        Map<String, List<CreditNoteItem>> cnItemMap = new HashMap<>();
        if (!notes.isEmpty()) {
            for (CreditNoteItem cni : creditNoteItemRepository.findByCreditNoteIdIn(notes.stream().map(CreditNote::getId).toList())) {
                cnItemMap.computeIfAbsent(cni.getCreditNote().getId(), k -> new ArrayList<>()).add(cni);
            }
        }
        List<CreditNoteFull> cnFulls = notes.stream()
                .map(n -> new CreditNoteFull(n, cnItemMap.getOrDefault(n.getId(), List.of())))
                .toList();
        return new InvoiceFull(inv, items, payments, cnFulls);
    }

    private InventoryBatch resolveBatchForLine(String orgId, Product product, String warehouseId, String batchId) {
        if (batchId != null && !batchId.isBlank()) {
            return batchRepository.findByIdAndOrganizationIdAndProductIdAndWarehouseId(
                    batchId.trim(), orgId, product.getId(), warehouseId
            ).orElseThrow(() -> ApiException.notFound("Selected batch not found in warehouse"));
        }
        if (product.isHasExpiry()) {
            List<InventoryBatch> fefo = batchRepository.findAvailableBatchesFefo(orgId, product.getId(), warehouseId);
            if (!fefo.isEmpty()) {
                return fefo.getFirst();
            }
        }
        return null;
    }

    private String formatInvoiceSummary(Invoice inv, List<InvoiceItem> items) {
        String store = (inv.getOrganizationName() != null && !inv.getOrganizationName().isBlank())
                ? "zer0ut (" + inv.getOrganizationName() + ")"
                : "zer0ut";
        Instant ts = inv.getIssuedAt() != null ? inv.getIssuedAt() : inv.getCreatedAt();
        String dateStr = ts != null ? IST_FORMATTER.format(ts) + " IST" : "N/A";

        StringBuilder sb = new StringBuilder();
        sb.append("*").append(store).append(" — GST Tax Invoice*\n");
        sb.append("Invoice #: ").append(inv.getInvoiceNumber()).append("\n");
        sb.append("Purchase Date: ").append(dateStr).append("\n");
        if (inv.getWarehouseName() != null && !inv.getWarehouseName().isBlank()) {
            sb.append("Godown: ").append(inv.getWarehouseName()).append("\n");
        }
        sb.append("Customer: ").append(inv.getCustomerName()).append("\n\n");
        sb.append("*Items:*\n");
        for (int idx = 0; idx < items.size(); idx++) {
            InvoiceItem item = items.get(idx);
            String qtyStr = item.getQuantityDecimal().stripTrailingZeros().toPlainString();
            String unit = item.getUnitLabel() != null && !item.getUnitLabel().isBlank()
                    ? item.getUnitLabel()
                    : ("KG".equalsIgnoreCase(item.getUnitMode()) ? "kg" : "unit");
            sb.append(idx + 1).append(". ").append(item.getProductName());
            if (item.getHsnCode() != null && !item.getHsnCode().isBlank()) {
                sb.append(" [HSN ").append(item.getHsnCode()).append("]");
            }
            sb.append(" (").append(qtyStr).append(" ").append(unit)
                    .append(" @ ₹").append(item.getUnitPrice()).append(")");
            if (item.getDiscountAmount().compareTo(BigDecimal.ZERO) > 0) {
                sb.append(" | Disc: -₹").append(item.getDiscountAmount());
            }
            if (item.getTaxAmount().compareTo(BigDecimal.ZERO) > 0) {
                sb.append(" | Tax: ₹").append(item.getTaxAmount());
            }
            sb.append(" = ₹").append(item.getLineTotal()).append("\n");
        }
        sb.append("\nSubtotal: ₹").append(inv.getSubtotalAmount()).append("\n");
        sb.append("Total Discount: -₹").append(inv.getTotalDiscount()).append("\n");
        if (inv.getGstType() == Invoice.GstType.INTER_STATE) {
            sb.append("IGST: ₹").append(inv.getIgstTotal()).append("\n");
        } else {
            sb.append("CGST: ₹").append(inv.getCgstTotal())
                    .append(" | SGST: ₹").append(inv.getSgstTotal()).append("\n");
        }
        sb.append("*Grand Total: ₹").append(inv.getGrandTotal()).append("*\n");
        sb.append("Paid: ₹").append(inv.getPaidAmount())
                .append(" | Balance Due: ₹").append(inv.getBalanceDue()).append("\n");
        sb.append("Thank you for shopping with ").append(store).append("!");
        return sb.toString();
    }

    private Product resolveProduct(String orgId, String productId, String skuCode) {
        if (productId != null && !productId.isBlank()) {
            return productRepository.findByIdAndOrganizationId(productId, orgId)
                    .orElseThrow(() -> ApiException.notFound("Product not found"));
        }
        if (skuCode != null && !skuCode.isBlank()) {
            String code = skuCode.trim();
            return productRepository.findByOrganizationIdAndSkuCodeIgnoreCase(orgId, code)
                    .or(() -> productRepository.findByOrganizationIdAndBarcodeIgnoreCase(orgId, code))
                    .orElseThrow(() -> ApiException.notFound("No SKU found for code: " + code));
        }
        throw ApiException.badRequest("Each cart item must specify productId or skuCode");
    }
}
