package io.zer0ut.backend.enterprise;

import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.warehouse.Warehouse;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "rebalancing_recommendations")
public class RebalancingRecommendation {

    public enum Status { PENDING, EXECUTED, DISMISSED }

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, length = 64)
    private String organizationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "source_warehouse_id", nullable = false)
    private Warehouse sourceWarehouse;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "target_warehouse_id", nullable = false)
    private Warehouse targetWarehouse;

    @Column(name = "recommended_qty", nullable = false)
    private int recommendedQty;

    @Column(name = "estimated_transfer_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal estimatedTransferCost = BigDecimal.ZERO;

    @Column(name = "transit_days", nullable = false)
    private int transitDays = 2;

    @Column(nullable = false, length = 300)
    private String reason = "";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private Status status = Status.PENDING;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "executed_at")
    private Instant executedAt;

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "reb_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        if (this.createdAt == null) this.createdAt = Instant.now();
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public Product getProduct() { return product; }
    public void setProduct(Product product) { this.product = product; }
    public Warehouse getSourceWarehouse() { return sourceWarehouse; }
    public void setSourceWarehouse(Warehouse sourceWarehouse) { this.sourceWarehouse = sourceWarehouse; }
    public Warehouse getTargetWarehouse() { return targetWarehouse; }
    public void setTargetWarehouse(Warehouse targetWarehouse) { this.targetWarehouse = targetWarehouse; }
    public int getRecommendedQty() { return recommendedQty; }
    public void setRecommendedQty(int recommendedQty) { this.recommendedQty = recommendedQty; }
    public BigDecimal getEstimatedTransferCost() { return estimatedTransferCost; }
    public void setEstimatedTransferCost(BigDecimal estimatedTransferCost) { this.estimatedTransferCost = estimatedTransferCost; }
    public int getTransitDays() { return transitDays; }
    public void setTransitDays(int transitDays) { this.transitDays = transitDays; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getExecutedAt() { return executedAt; }
    public void setExecutedAt(Instant executedAt) { this.executedAt = executedAt; }
}
