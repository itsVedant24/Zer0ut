package io.zer0ut.backend.catalog;

import io.zer0ut.backend.supplier.Supplier;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
    name = "products",
    uniqueConstraints = @UniqueConstraint(name = "uq_product_org_sku", columnNames = {"organization_id", "sku_code"})
)
public class Product {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, length = 64)
    private String organizationId;

    @Column(name = "sku_code", nullable = false, length = 64)
    private String skuCode;

    @Column(length = 128)
    private String barcode;

    @Column(name = "hsn_code", nullable = false, length = 32)
    private String hsnCode = "";

    @Column(nullable = false, length = 200)
    private String name;

    @Column(nullable = false, length = 80)
    private String category = "General";

    @Column(name = "unit_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal unitCost = BigDecimal.ZERO;

    @Column(name = "selling_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal sellingPrice = BigDecimal.ZERO;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "supplier_id")
    private Supplier supplier;

    @Column(name = "reorder_point_static", nullable = false)
    private int reorderPointStatic = 10;

    @Column(name = "dead_stock_days_threshold", nullable = false)
    private int deadStockDaysThreshold = 60;

    @Column(name = "has_expiry", nullable = false)
    private boolean hasExpiry = false;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "case_pack_qty", nullable = false)
    private int casePackQty = 1;

    @Column(name = "service_level_target", nullable = false, precision = 4, scale = 2)
    private BigDecimal serviceLevelTarget = new BigDecimal("0.95");

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "prd_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        if (this.createdAt == null) this.createdAt = Instant.now();
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public String getSkuCode() { return skuCode; }
    public void setSkuCode(String skuCode) { this.skuCode = skuCode; }
    public String getBarcode() { return barcode; }
    public void setBarcode(String barcode) { this.barcode = barcode; }
    public String getHsnCode() { return hsnCode; }
    public void setHsnCode(String hsnCode) { this.hsnCode = hsnCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public BigDecimal getUnitCost() { return unitCost; }
    public void setUnitCost(BigDecimal unitCost) { this.unitCost = unitCost; }
    public BigDecimal getSellingPrice() { return sellingPrice; }
    public void setSellingPrice(BigDecimal sellingPrice) { this.sellingPrice = sellingPrice; }
    public Supplier getSupplier() { return supplier; }
    public void setSupplier(Supplier supplier) { this.supplier = supplier; }
    public int getReorderPointStatic() { return reorderPointStatic; }
    public void setReorderPointStatic(int reorderPointStatic) { this.reorderPointStatic = reorderPointStatic; }
    public int getDeadStockDaysThreshold() { return deadStockDaysThreshold; }
    public void setDeadStockDaysThreshold(int deadStockDaysThreshold) { this.deadStockDaysThreshold = deadStockDaysThreshold; }
    public boolean isHasExpiry() { return hasExpiry; }
    public void setHasExpiry(boolean hasExpiry) { this.hasExpiry = hasExpiry; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public int getCasePackQty() { return casePackQty; }
    public void setCasePackQty(int casePackQty) { this.casePackQty = casePackQty; }
    public BigDecimal getServiceLevelTarget() { return serviceLevelTarget; }
    public void setServiceLevelTarget(BigDecimal serviceLevelTarget) { this.serviceLevelTarget = serviceLevelTarget; }
    public Instant getCreatedAt() { return createdAt; }
}
