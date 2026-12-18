package io.zer0ut.backend.po;

import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.warehouse.Warehouse;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.util.UUID;

@Entity
@Table(name = "purchase_order_items")
public class PurchaseOrderItem {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, length = 64)
    private String organizationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "purchase_order_id", nullable = false)
    private PurchaseOrder purchaseOrder;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "warehouse_id", nullable = false)
    private Warehouse warehouse;

    @Column(name = "requested_qty", nullable = false)
    private int requestedQty;

    @Column(name = "moq_applied", nullable = false)
    private int moqApplied = 1;

    @Column(name = "case_pack_applied", nullable = false)
    private int casePackApplied = 1;

    @Column(name = "ordered_qty", nullable = false)
    private int orderedQty;

    @Column(name = "received_qty", nullable = false)
    private int receivedQty = 0;

    @Column(name = "unit_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitCost = BigDecimal.ZERO;

    @Column(name = "adjustment_reason", nullable = false, length = 255)
    private String adjustmentReason = "";

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "poi_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public PurchaseOrder getPurchaseOrder() { return purchaseOrder; }
    public void setPurchaseOrder(PurchaseOrder purchaseOrder) { this.purchaseOrder = purchaseOrder; }
    public Product getProduct() { return product; }
    public void setProduct(Product product) { this.product = product; }
    public Warehouse getWarehouse() { return warehouse; }
    public void setWarehouse(Warehouse warehouse) { this.warehouse = warehouse; }
    public int getRequestedQty() { return requestedQty; }
    public void setRequestedQty(int requestedQty) { this.requestedQty = requestedQty; }
    public int getMoqApplied() { return moqApplied; }
    public void setMoqApplied(int moqApplied) { this.moqApplied = moqApplied; }
    public int getCasePackApplied() { return casePackApplied; }
    public void setCasePackApplied(int casePackApplied) { this.casePackApplied = casePackApplied; }
    public int getOrderedQty() { return orderedQty; }
    public void setOrderedQty(int orderedQty) { this.orderedQty = orderedQty; }
    public int getReceivedQty() { return receivedQty; }
    public void setReceivedQty(int receivedQty) { this.receivedQty = receivedQty; }
    public BigDecimal getUnitCost() { return unitCost; }
    public void setUnitCost(BigDecimal unitCost) { this.unitCost = unitCost; }
    public String getAdjustmentReason() { return adjustmentReason; }
    public void setAdjustmentReason(String adjustmentReason) { this.adjustmentReason = adjustmentReason; }
}
