package io.zer0ut.backend.forecast;

import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.warehouse.Warehouse;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(name = "sku_forecasts")
public class SkuForecast {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, length = 64)
    private String organizationId;

    @Column(name = "run_id", nullable = false, length = 64)
    private String runId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "warehouse_id", nullable = false)
    private Warehouse warehouse;

    @Column(name = "forecast_date", nullable = false)
    private LocalDate forecastDate;

    @Column(name = "worst_case_qty", nullable = false, precision = 12, scale = 2)
    private BigDecimal worstCaseQty = BigDecimal.ZERO;

    @Column(name = "expected_qty", nullable = false, precision = 12, scale = 2)
    private BigDecimal expectedQty = BigDecimal.ZERO;

    @Column(name = "best_case_qty", nullable = false, precision = 12, scale = 2)
    private BigDecimal bestCaseQty = BigDecimal.ZERO;

    @Column(name = "actual_qty", precision = 12, scale = 2)
    private BigDecimal actualQty;

    @Column(name = "dynamic_reorder_point", nullable = false)
    private int dynamicReorderPoint = 0;

    @Column(name = "safety_stock_qty", nullable = false)
    private int safetyStockQty = 0;

    @Column(name = "lead_time_mean_days", nullable = false, precision = 6, scale = 2)
    private BigDecimal leadTimeMeanDays = new BigDecimal("7.00");

    @Column(name = "lead_time_std_days", nullable = false, precision = 6, scale = 2)
    private BigDecimal leadTimeStdDays = BigDecimal.ZERO;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "sfc_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        if (this.createdAt == null) this.createdAt = Instant.now();
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public String getRunId() { return runId; }
    public void setRunId(String runId) { this.runId = runId; }
    public Product getProduct() { return product; }
    public void setProduct(Product product) { this.product = product; }
    public Warehouse getWarehouse() { return warehouse; }
    public void setWarehouse(Warehouse warehouse) { this.warehouse = warehouse; }
    public LocalDate getForecastDate() { return forecastDate; }
    public void setForecastDate(LocalDate forecastDate) { this.forecastDate = forecastDate; }
    public BigDecimal getWorstCaseQty() { return worstCaseQty; }
    public void setWorstCaseQty(BigDecimal worstCaseQty) { this.worstCaseQty = worstCaseQty; }
    public BigDecimal getExpectedQty() { return expectedQty; }
    public void setExpectedQty(BigDecimal expectedQty) { this.expectedQty = expectedQty; }
    public BigDecimal getBestCaseQty() { return bestCaseQty; }
    public void setBestCaseQty(BigDecimal bestCaseQty) { this.bestCaseQty = bestCaseQty; }
    public BigDecimal getActualQty() { return actualQty; }
    public void setActualQty(BigDecimal actualQty) { this.actualQty = actualQty; }
    public int getDynamicReorderPoint() { return dynamicReorderPoint; }
    public void setDynamicReorderPoint(int dynamicReorderPoint) { this.dynamicReorderPoint = dynamicReorderPoint; }
    public int getSafetyStockQty() { return safetyStockQty; }
    public void setSafetyStockQty(int safetyStockQty) { this.safetyStockQty = safetyStockQty; }
    public BigDecimal getLeadTimeMeanDays() { return leadTimeMeanDays; }
    public void setLeadTimeMeanDays(BigDecimal leadTimeMeanDays) { this.leadTimeMeanDays = leadTimeMeanDays; }
    public BigDecimal getLeadTimeStdDays() { return leadTimeStdDays; }
    public void setLeadTimeStdDays(BigDecimal leadTimeStdDays) { this.leadTimeStdDays = leadTimeStdDays; }
    public Instant getCreatedAt() { return createdAt; }
}
