package io.zer0ut.backend.billing;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
    name = "invoices",
    uniqueConstraints = @UniqueConstraint(name = "uq_invoice_org_number", columnNames = {"organization_id", "invoice_number"})
)
public class Invoice {

    public enum DiscountType { AMOUNT, PERCENT }
    public enum Status { PAID, CANCELLED }
    public enum DeliveryStatus { NOT_SENT, EMAIL_SENT, WHATSAPP_SENT, SENT_BOTH }
    public enum GstType { INTRA_STATE, INTER_STATE }
    public enum PaymentState { PAID, PARTIAL, CREDIT }
    public enum ChannelDeliveryStatus { PENDING, SENT, FAILED }

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, length = 64)
    private String organizationId;

    @Column(name = "organization_name", nullable = false, length = 160)
    private String organizationName = "";

    @Column(name = "warehouse_id", nullable = false, length = 64)
    private String warehouseId;

    @Column(name = "warehouse_name", nullable = false, length = 160)
    private String warehouseName = "";

    @Column(name = "invoice_number", nullable = false, length = 64)
    private String invoiceNumber;

    @Column(name = "idempotency_key", length = 128)
    private String idempotencyKey;

    @Enumerated(EnumType.STRING)
    @Column(name = "gst_type", nullable = false, length = 16)
    private GstType gstType = GstType.INTRA_STATE;

    @Column(name = "customer_name", nullable = false, length = 160)
    private String customerName = "Walk-in";

    @Column(name = "customer_email", nullable = false, length = 255)
    private String customerEmail = "";

    @Column(name = "customer_phone", nullable = false, length = 40)
    private String customerPhone = "";

    @Column(name = "subtotal_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal subtotalAmount = BigDecimal.ZERO;

    @Column(name = "item_discount_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal itemDiscountTotal = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "cart_discount_type", nullable = false, length = 16)
    private DiscountType cartDiscountType = DiscountType.AMOUNT;

    @Column(name = "cart_discount_value", nullable = false, precision = 12, scale = 2)
    private BigDecimal cartDiscountValue = BigDecimal.ZERO;

    @Column(name = "cart_discount_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal cartDiscountAmount = BigDecimal.ZERO;

    @Column(name = "total_discount", nullable = false, precision = 14, scale = 2)
    private BigDecimal totalDiscount = BigDecimal.ZERO;

    @Column(name = "taxable_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal taxableAmount = BigDecimal.ZERO;

    @Column(name = "cart_tax_rate", nullable = false, precision = 6, scale = 2)
    private BigDecimal cartTaxRate = BigDecimal.ZERO;

    @Column(name = "tax_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal taxTotal = BigDecimal.ZERO;

    @Column(name = "cgst_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal cgstTotal = BigDecimal.ZERO;

    @Column(name = "sgst_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal sgstTotal = BigDecimal.ZERO;

    @Column(name = "igst_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal igstTotal = BigDecimal.ZERO;

    @Column(name = "grand_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal grandTotal = BigDecimal.ZERO;

    @Column(name = "paid_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal paidAmount = BigDecimal.ZERO;

    @Column(name = "balance_due", nullable = false, precision = 14, scale = 2)
    private BigDecimal balanceDue = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_state", nullable = false, length = 24)
    private PaymentState paymentState = PaymentState.PAID;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private Status status = Status.PAID;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_status", nullable = false, length = 24)
    private DeliveryStatus deliveryStatus = DeliveryStatus.NOT_SENT;

    @Enumerated(EnumType.STRING)
    @Column(name = "email_delivery_status", nullable = false, length = 16)
    private ChannelDeliveryStatus emailDeliveryStatus = ChannelDeliveryStatus.PENDING;

    @Enumerated(EnumType.STRING)
    @Column(name = "whatsapp_delivery_status", nullable = false, length = 16)
    private ChannelDeliveryStatus whatsappDeliveryStatus = ChannelDeliveryStatus.PENDING;

    @Column(name = "email_sent_at")
    private Instant emailSentAt;

    @Column(name = "whatsapp_sent_at")
    private Instant whatsappSentAt;

    @Column(name = "issued_at", nullable = false, updatable = false)
    private Instant issuedAt;

    @Column(name = "created_by", length = 64)
    private String createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "inv_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        Instant now = Instant.now();
        if (this.createdAt == null) this.createdAt = now;
        if (this.issuedAt == null) this.issuedAt = this.createdAt;
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public String getOrganizationName() { return organizationName; }
    public void setOrganizationName(String organizationName) { this.organizationName = organizationName; }
    public String getWarehouseId() { return warehouseId; }
    public void setWarehouseId(String warehouseId) { this.warehouseId = warehouseId; }
    public String getWarehouseName() { return warehouseName; }
    public void setWarehouseName(String warehouseName) { this.warehouseName = warehouseName; }
    public String getInvoiceNumber() { return invoiceNumber; }
    public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }
    public GstType getGstType() { return gstType; }
    public void setGstType(GstType gstType) { this.gstType = gstType; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }
    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String customerPhone) { this.customerPhone = customerPhone; }
    public BigDecimal getSubtotalAmount() { return subtotalAmount; }
    public void setSubtotalAmount(BigDecimal subtotalAmount) { this.subtotalAmount = subtotalAmount; }
    public BigDecimal getItemDiscountTotal() { return itemDiscountTotal; }
    public void setItemDiscountTotal(BigDecimal itemDiscountTotal) { this.itemDiscountTotal = itemDiscountTotal; }
    public DiscountType getCartDiscountType() { return cartDiscountType; }
    public void setCartDiscountType(DiscountType cartDiscountType) { this.cartDiscountType = cartDiscountType; }
    public BigDecimal getCartDiscountValue() { return cartDiscountValue; }
    public void setCartDiscountValue(BigDecimal cartDiscountValue) { this.cartDiscountValue = cartDiscountValue; }
    public BigDecimal getCartDiscountAmount() { return cartDiscountAmount; }
    public void setCartDiscountAmount(BigDecimal cartDiscountAmount) { this.cartDiscountAmount = cartDiscountAmount; }
    public BigDecimal getTotalDiscount() { return totalDiscount; }
    public void setTotalDiscount(BigDecimal totalDiscount) { this.totalDiscount = totalDiscount; }
    public BigDecimal getTaxableAmount() { return taxableAmount; }
    public void setTaxableAmount(BigDecimal taxableAmount) { this.taxableAmount = taxableAmount; }
    public BigDecimal getCartTaxRate() { return cartTaxRate; }
    public void setCartTaxRate(BigDecimal cartTaxRate) { this.cartTaxRate = cartTaxRate; }
    public BigDecimal getTaxTotal() { return taxTotal; }
    public void setTaxTotal(BigDecimal taxTotal) { this.taxTotal = taxTotal; }
    public BigDecimal getCgstTotal() { return cgstTotal; }
    public void setCgstTotal(BigDecimal cgstTotal) { this.cgstTotal = cgstTotal; }
    public BigDecimal getSgstTotal() { return sgstTotal; }
    public void setSgstTotal(BigDecimal sgstTotal) { this.sgstTotal = sgstTotal; }
    public BigDecimal getIgstTotal() { return igstTotal; }
    public void setIgstTotal(BigDecimal igstTotal) { this.igstTotal = igstTotal; }
    public BigDecimal getGrandTotal() { return grandTotal; }
    public void setGrandTotal(BigDecimal grandTotal) { this.grandTotal = grandTotal; }
    public BigDecimal getPaidAmount() { return paidAmount; }
    public void setPaidAmount(BigDecimal paidAmount) { this.paidAmount = paidAmount; }
    public BigDecimal getBalanceDue() { return balanceDue; }
    public void setBalanceDue(BigDecimal balanceDue) { this.balanceDue = balanceDue; }
    public PaymentState getPaymentState() { return paymentState; }
    public void setPaymentState(PaymentState paymentState) { this.paymentState = paymentState; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public DeliveryStatus getDeliveryStatus() { return deliveryStatus; }
    public void setDeliveryStatus(DeliveryStatus deliveryStatus) { this.deliveryStatus = deliveryStatus; }
    public ChannelDeliveryStatus getEmailDeliveryStatus() { return emailDeliveryStatus; }
    public void setEmailDeliveryStatus(ChannelDeliveryStatus emailDeliveryStatus) { this.emailDeliveryStatus = emailDeliveryStatus; }
    public ChannelDeliveryStatus getWhatsappDeliveryStatus() { return whatsappDeliveryStatus; }
    public void setWhatsappDeliveryStatus(ChannelDeliveryStatus whatsappDeliveryStatus) { this.whatsappDeliveryStatus = whatsappDeliveryStatus; }
    public Instant getEmailSentAt() { return emailSentAt; }
    public void setEmailSentAt(Instant emailSentAt) { this.emailSentAt = emailSentAt; }
    public Instant getWhatsappSentAt() { return whatsappSentAt; }
    public void setWhatsappSentAt(Instant whatsappSentAt) { this.whatsappSentAt = whatsappSentAt; }
    public Instant getIssuedAt() { return issuedAt; }
    public void setIssuedAt(Instant issuedAt) { this.issuedAt = issuedAt; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Instant getCreatedAt() { return createdAt; }
}
