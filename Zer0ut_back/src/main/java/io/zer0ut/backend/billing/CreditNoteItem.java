package io.zer0ut.backend.billing;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "credit_note_items")
public class CreditNoteItem {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, length = 64)
    private String organizationId;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "credit_note_id", nullable = false)
    private CreditNote creditNote;

    @Column(name = "invoice_item_id", nullable = false, length = 64)
    private String invoiceItemId;

    @Column(name = "product_id", nullable = false, length = 64)
    private String productId;

    @Column(name = "sku_code", nullable = false, length = 64)
    private String skuCode;

    @Column(name = "product_name", nullable = false, length = 200)
    private String productName;

    @Column(name = "quantity_decimal", nullable = false, precision = 12, scale = 3)
    private BigDecimal quantityDecimal = BigDecimal.ONE;

    @Column(name = "unit_label", nullable = false, length = 16)
    private String unitLabel = "unit";

    @Column(name = "refund_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal refundAmount = BigDecimal.ZERO;

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "cni_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public CreditNote getCreditNote() { return creditNote; }
    public void setCreditNote(CreditNote creditNote) { this.creditNote = creditNote; }
    public String getInvoiceItemId() { return invoiceItemId; }
    public void setInvoiceItemId(String invoiceItemId) { this.invoiceItemId = invoiceItemId; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getSkuCode() { return skuCode; }
    public void setSkuCode(String skuCode) { this.skuCode = skuCode; }
    public String getProductName() { return productName; }
    public void setProductName(String productName) { this.productName = productName; }
    public BigDecimal getQuantityDecimal() { return quantityDecimal; }
    public void setQuantityDecimal(BigDecimal quantityDecimal) { this.quantityDecimal = quantityDecimal; }
    public String getUnitLabel() { return unitLabel; }
    public void setUnitLabel(String unitLabel) { this.unitLabel = unitLabel; }
    public BigDecimal getRefundAmount() { return refundAmount; }
    public void setRefundAmount(BigDecimal refundAmount) { this.refundAmount = refundAmount; }
}
