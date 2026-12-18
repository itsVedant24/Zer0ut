package io.zer0ut.backend.billing;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import io.zer0ut.backend.inventory.InventoryBatch;
import io.zer0ut.backend.inventory.InventoryBatchRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/invoices")
public class BillingController {

    private final BillingService billingService;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceItemRepository invoiceItemRepository;
    private final InvoicePaymentRepository paymentRepository;
    private final CreditNoteRepository creditNoteRepository;
    private final CreditNoteItemRepository creditNoteItemRepository;
    private final InventoryBatchRepository batchRepository;

    public BillingController(
            BillingService billingService,
            InvoiceRepository invoiceRepository,
            InvoiceItemRepository invoiceItemRepository,
            InvoicePaymentRepository paymentRepository,
            CreditNoteRepository creditNoteRepository,
            CreditNoteItemRepository creditNoteItemRepository,
            InventoryBatchRepository batchRepository
    ) {
        this.billingService = billingService;
        this.invoiceRepository = invoiceRepository;
        this.invoiceItemRepository = invoiceItemRepository;
        this.paymentRepository = paymentRepository;
        this.creditNoteRepository = creditNoteRepository;
        this.creditNoteItemRepository = creditNoteItemRepository;
        this.batchRepository = batchRepository;
    }

    public record InvoiceLineRequest(
            String productId,
            String skuCode,
            BigDecimal quantity,
            String unitMode,
            String batchId,
            Invoice.DiscountType discountType,
            BigDecimal discountValue,
            BigDecimal taxRate
    ) {}

    public record PaymentRequest(
            InvoicePayment.TenderMethod method,
            BigDecimal amount,
            String referenceNote
    ) {}

    public record CreateInvoiceRequest(
            @NotBlank String warehouseId,
            Invoice.GstType gstType,
            String customerName,
            String customerEmail,
            String customerPhone,
            Invoice.DiscountType cartDiscountType,
            BigDecimal cartDiscountValue,
            BigDecimal cartTaxRate,
            @NotEmpty List<InvoiceLineRequest> items,
            List<PaymentRequest> payments
    ) {}

    public record ReturnLineRequest(
            @NotBlank String invoiceItemId,
            BigDecimal quantity
    ) {}

    public record CreateCreditNoteRequest(
            String reason,
            @NotEmpty List<ReturnLineRequest> items
    ) {}

    public record BatchOptionDto(
            String id,
            String batchNumber,
            Instant expiryDate,
            int remainingQty
    ) {}

    public record InvoiceItemDto(
            String id,
            String productId,
            String skuCode,
            String productName,
            String hsnCode,
            String batchId,
            String batchNumber,
            int quantity,
            String unitMode,
            String pricingMode,
            String unitLabel,
            BigDecimal quantityDecimal,
            BigDecimal unitPrice,
            BigDecimal lineGross,
            Invoice.DiscountType discountType,
            BigDecimal discountValue,
            BigDecimal discountAmount,
            BigDecimal taxRate,
            BigDecimal taxAmount,
            BigDecimal cgstAmount,
            BigDecimal sgstAmount,
            BigDecimal igstAmount,
            BigDecimal lineTotal
    ) {}

    public record InvoicePaymentDto(
            String id,
            InvoicePayment.TenderMethod method,
            BigDecimal amount,
            String referenceNote,
            Instant createdAt
    ) {}

    public record CreditNoteItemDto(
            String id,
            String invoiceItemId,
            String productId,
            String skuCode,
            String productName,
            BigDecimal quantityDecimal,
            String unitLabel,
            BigDecimal refundAmount
    ) {}

    public record CreditNoteDto(
            String id,
            String creditNoteNumber,
            String reason,
            BigDecimal totalRefundAmount,
            Instant createdAt,
            List<CreditNoteItemDto> items
    ) {}

    public record InvoiceDto(
            String id,
            String invoiceNumber,
            String organizationName,
            String warehouseId,
            String warehouseName,
            Invoice.GstType gstType,
            String customerName,
            String customerEmail,
            String customerPhone,
            BigDecimal subtotalAmount,
            BigDecimal itemDiscountTotal,
            Invoice.DiscountType cartDiscountType,
            BigDecimal cartDiscountValue,
            BigDecimal cartDiscountAmount,
            BigDecimal totalDiscount,
            BigDecimal taxableAmount,
            BigDecimal cartTaxRate,
            BigDecimal taxTotal,
            BigDecimal cgstTotal,
            BigDecimal sgstTotal,
            BigDecimal igstTotal,
            BigDecimal grandTotal,
            BigDecimal paidAmount,
            BigDecimal balanceDue,
            Invoice.PaymentState paymentState,
            Invoice.Status status,
            Invoice.Status paymentStatus,
            Invoice.DeliveryStatus deliveryStatus,
            Invoice.ChannelDeliveryStatus emailDeliveryStatus,
            Invoice.ChannelDeliveryStatus whatsappDeliveryStatus,
            Instant emailSentAt,
            Instant whatsappSentAt,
            Instant issuedAt,
            Instant createdAt,
            List<InvoiceItemDto> items,
            List<InvoicePaymentDto> payments,
            List<CreditNoteDto> creditNotes
    ) {}

    @GetMapping("/batches")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<BatchOptionDto>>> listFefoBatches(
            @RequestParam("productId") String productId,
            @RequestParam("warehouseId") String warehouseId
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        List<BatchOptionDto> batches = batchRepository.findAvailableBatchesFefo(orgId, productId, warehouseId)
                .stream()
                .map(b -> new BatchOptionDto(b.getId(), b.getBatchNumber(), b.getExpiryDate(), b.getRemainingQty()))
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(batches));
    }

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<InvoiceDto>>> list() {
        String orgId = TenantPrincipal.current().organizationId();
        List<Invoice> invoices = invoiceRepository.findTop50ByOrganizationIdOrderByCreatedAtDesc(orgId);
        if (invoices.isEmpty()) {
            return ResponseEntity.ok(ApiResponse.ok(List.of()));
        }
        List<String> ids = invoices.stream().map(Invoice::getId).toList();
        Map<String, List<InvoiceItemDto>> itemsByInv = invoiceItemRepository.findByInvoiceIdIn(ids).stream()
                .collect(Collectors.groupingBy(
                        i -> i.getInvoice().getId(),
                        Collectors.mapping(this::toItemDto, Collectors.toList())
                ));
        Map<String, List<InvoicePaymentDto>> paymentsByInv = paymentRepository.findByInvoiceIdIn(ids).stream()
                .collect(Collectors.groupingBy(
                        p -> p.getInvoice().getId(),
                        Collectors.mapping(this::toPaymentDto, Collectors.toList())
                ));

        List<CreditNote> creditNotes = creditNoteRepository.findByInvoiceIdInOrderByCreatedAtDesc(ids);
        Map<String, List<CreditNoteItemDto>> cnItemsByCn = creditNotes.isEmpty()
                ? Map.of()
                : creditNoteItemRepository.findByCreditNoteIdIn(creditNotes.stream().map(CreditNote::getId).toList())
                        .stream()
                        .collect(Collectors.groupingBy(
                                cni -> cni.getCreditNote().getId(),
                                Collectors.mapping(this::toCreditNoteItemDto, Collectors.toList())
                        ));
        Map<String, List<CreditNoteDto>> cnByInv = creditNotes.stream()
                .collect(Collectors.groupingBy(
                        CreditNote::getInvoiceId,
                        Collectors.mapping(cn -> new CreditNoteDto(
                                cn.getId(), cn.getCreditNoteNumber(), cn.getReason(),
                                cn.getTotalRefundAmount(), cn.getCreatedAt(),
                                cnItemsByCn.getOrDefault(cn.getId(), List.of())
                        ), Collectors.toList())
                ));

        List<InvoiceDto> dtos = invoices.stream()
                .map(inv -> toDto(
                        inv,
                        itemsByInv.getOrDefault(inv.getId(), List.of()),
                        paymentsByInv.getOrDefault(inv.getId(), List.of()),
                        cnByInv.getOrDefault(inv.getId(), List.of())
                ))
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(dtos));
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<InvoiceDto>> getOne(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        Invoice inv = invoiceRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Invoice not found"));
        return ResponseEntity.ok(ApiResponse.ok(toFullDto(billingService.loadFullInvoice(inv))));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<InvoiceDto>> create(
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody CreateInvoiceRequest req
    ) {
        TenantPrincipal p = TenantPrincipal.current();
        List<BillingService.CartLineInput> lines = req.items().stream()
                .map(l -> new BillingService.CartLineInput(
                        l.productId(), l.skuCode(), l.quantity(), l.unitMode(),
                        l.batchId(), l.discountType(), l.discountValue(), l.taxRate()
                ))
                .toList();
        List<BillingService.PaymentInput> payments = req.payments() == null
                ? List.of()
                : req.payments().stream()
                        .map(pm -> new BillingService.PaymentInput(pm.method(), pm.amount(), pm.referenceNote()))
                        .toList();

        BillingService.InvoiceFull created = billingService.createInvoice(new BillingService.CreateInvoiceCommand(
                p.organizationId(),
                req.warehouseId(),
                idempotencyKey,
                req.gstType(),
                req.customerName(),
                req.customerEmail(),
                req.customerPhone(),
                req.cartDiscountType(),
                req.cartDiscountValue(),
                req.cartTaxRate(),
                lines,
                payments,
                p.userId()
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(toFullDto(created)));
    }

    @PostMapping("/{id}/payments")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<InvoiceDto>> addPayment(
            @PathVariable String id,
            @Valid @RequestBody PaymentRequest req
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        BillingService.InvoiceFull updated = billingService.recordAdditionalPayment(
                orgId,
                id,
                new BillingService.PaymentInput(req.method(), req.amount(), req.referenceNote())
        );
        return ResponseEntity.ok(ApiResponse.ok(toFullDto(updated)));
    }

    @PostMapping("/{id}/credit-notes")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<CreditNoteDto>> createCreditNote(
            @PathVariable String id,
            @Valid @RequestBody CreateCreditNoteRequest req
    ) {
        TenantPrincipal p = TenantPrincipal.current();
        List<BillingService.ReturnLineInput> lines = req.items().stream()
                .map(l -> new BillingService.ReturnLineInput(l.invoiceItemId(), l.quantity()))
                .toList();
        BillingService.CreditNoteFull created = billingService.createCreditNote(new BillingService.CreateCreditNoteCommand(
                p.organizationId(), id, req.reason(), lines, p.userId()
        ));
        CreditNote cn = created.creditNote();
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(new CreditNoteDto(
                cn.getId(),
                cn.getCreditNoteNumber(),
                cn.getReason(),
                cn.getTotalRefundAmount(),
                cn.getCreatedAt(),
                created.items().stream().map(this::toCreditNoteItemDto).toList()
        )));
    }

    @PostMapping("/{id}/send-email")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> sendEmail(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        Map<String, Object> result = billingService.markEmailSent(orgId, id);
        BillingService.InvoiceFull full = (BillingService.InvoiceFull) result.get("invoiceFull");
        return ResponseEntity.ok(ApiResponse.ok(Map.of(
                "invoice", toFullDto(full),
                "emailSubject", result.get("emailSubject"),
                "emailBody", result.get("emailBody")
        )));
    }

    @PostMapping("/{id}/send-whatsapp")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> sendWhatsapp(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        Map<String, Object> result = billingService.markWhatsappSent(orgId, id);
        BillingService.InvoiceFull full = (BillingService.InvoiceFull) result.get("invoiceFull");
        return ResponseEntity.ok(ApiResponse.ok(Map.of(
                "invoice", toFullDto(full),
                "whatsappUrl", result.get("whatsappUrl"),
                "message", result.get("message")
        )));
    }

    private InvoiceFullDtoHelper toFullDtoHelper(BillingService.InvoiceFull full) {
        return new InvoiceFullDtoHelper(full);
    }

    private InvoiceDto toFullDto(BillingService.InvoiceFull full) {
        return toDto(
                full.invoice(),
                full.items().stream().map(this::toItemDto).toList(),
                full.payments().stream().map(this::toPaymentDto).toList(),
                full.creditNotes().stream().map(cn -> new CreditNoteDto(
                        cn.creditNote().getId(),
                        cn.creditNote().getCreditNoteNumber(),
                        cn.creditNote().getReason(),
                        cn.creditNote().getTotalRefundAmount(),
                        cn.creditNote().getCreatedAt(),
                        cn.items().stream().map(this::toCreditNoteItemDto).toList()
                )).toList()
        );
    }

    private record InvoiceFullDtoHelper(BillingService.InvoiceFull full) {}

    private InvoiceItemDto toItemDto(InvoiceItem i) {
        String pricingMode = "KG".equalsIgnoreCase(i.getUnitMode()) ? "PER_KILO" : "PER_UNIT";
        String unitLabel = i.getUnitLabel() != null && !i.getUnitLabel().isBlank()
                ? i.getUnitLabel()
                : ("KG".equalsIgnoreCase(i.getUnitMode()) ? "kg" : "unit");
        return new InvoiceItemDto(
                i.getId(), i.getProductId(), i.getSkuCode(), i.getProductName(),
                i.getHsnCode(), i.getBatchId(), i.getBatchNumber(),
                i.getQuantity(), i.getUnitMode(), pricingMode, unitLabel,
                i.getQuantityDecimal(), i.getUnitPrice(), i.getLineGross(),
                i.getDiscountType(), i.getDiscountValue(), i.getDiscountAmount(),
                i.getTaxRate(), i.getTaxAmount(), i.getCgstAmount(), i.getSgstAmount(), i.getIgstAmount(),
                i.getLineTotal()
        );
    }

    private InvoicePaymentDto toPaymentDto(InvoicePayment p) {
        return new InvoicePaymentDto(p.getId(), p.getTenderMethod(), p.getAmount(), p.getReferenceNote(), p.getCreatedAt());
    }

    private CreditNoteItemDto toCreditNoteItemDto(CreditNoteItem c) {
        return new CreditNoteItemDto(
                c.getId(), c.getInvoiceItemId(), c.getProductId(), c.getSkuCode(),
                c.getProductName(), c.getQuantityDecimal(), c.getUnitLabel(), c.getRefundAmount()
        );
    }

    private InvoiceDto toDto(
            Invoice inv,
            List<InvoiceItemDto> items,
            List<InvoicePaymentDto> payments,
            List<CreditNoteDto> creditNotes
    ) {
        return new InvoiceDto(
                inv.getId(), inv.getInvoiceNumber(), inv.getOrganizationName(),
                inv.getWarehouseId(), inv.getWarehouseName(), inv.getGstType(),
                inv.getCustomerName(), inv.getCustomerEmail(), inv.getCustomerPhone(),
                inv.getSubtotalAmount(), inv.getItemDiscountTotal(),
                inv.getCartDiscountType(), inv.getCartDiscountValue(), inv.getCartDiscountAmount(),
                inv.getTotalDiscount(), inv.getTaxableAmount(),
                inv.getCartTaxRate(), inv.getTaxTotal(),
                inv.getCgstTotal(), inv.getSgstTotal(), inv.getIgstTotal(),
                inv.getGrandTotal(), inv.getPaidAmount(), inv.getBalanceDue(), inv.getPaymentState(),
                inv.getStatus(), inv.getStatus(), inv.getDeliveryStatus(),
                inv.getEmailDeliveryStatus(), inv.getWhatsappDeliveryStatus(),
                inv.getEmailSentAt(), inv.getWhatsappSentAt(),
                inv.getIssuedAt() != null ? inv.getIssuedAt() : inv.getCreatedAt(),
                inv.getCreatedAt(),
                items, payments, creditNotes
        );
    }
}
