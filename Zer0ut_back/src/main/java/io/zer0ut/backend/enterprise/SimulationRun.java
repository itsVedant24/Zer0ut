package io.zer0ut.backend.enterprise;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "simulation_runs")
public class SimulationRun {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, length = 64)
    private String organizationId;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(name = "lead_time_delta_days", nullable = false)
    private int leadTimeDeltaDays = 0;

    @Column(name = "demand_multiplier", nullable = false, precision = 6, scale = 2)
    private BigDecimal demandMultiplier = BigDecimal.ONE;

    @Column(name = "service_level_override", precision = 4, scale = 2)
    private BigDecimal serviceLevelOverride;

    @Column(name = "affected_skus_count", nullable = false)
    private int affectedSkusCount = 0;

    @Column(name = "projected_stockout_value", nullable = false, precision = 14, scale = 2)
    private BigDecimal projectedStockoutValue = BigDecimal.ZERO;

    @Column(name = "working_capital_delta", nullable = false, precision = 14, scale = 2)
    private BigDecimal workingCapitalDelta = BigDecimal.ZERO;

    @Column(name = "result_json", nullable = false, columnDefinition = "TEXT")
    private String resultJson = "[]";

    @Column(name = "created_by", length = 64)
    private String createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "sim_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        if (this.createdAt == null) this.createdAt = Instant.now();
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public int getLeadTimeDeltaDays() { return leadTimeDeltaDays; }
    public void setLeadTimeDeltaDays(int leadTimeDeltaDays) { this.leadTimeDeltaDays = leadTimeDeltaDays; }
    public BigDecimal getDemandMultiplier() { return demandMultiplier; }
    public void setDemandMultiplier(BigDecimal demandMultiplier) { this.demandMultiplier = demandMultiplier; }
    public BigDecimal getServiceLevelOverride() { return serviceLevelOverride; }
    public void setServiceLevelOverride(BigDecimal serviceLevelOverride) { this.serviceLevelOverride = serviceLevelOverride; }
    public int getAffectedSkusCount() { return affectedSkusCount; }
    public void setAffectedSkusCount(int affectedSkusCount) { this.affectedSkusCount = affectedSkusCount; }
    public BigDecimal getProjectedStockoutValue() { return projectedStockoutValue; }
    public void setProjectedStockoutValue(BigDecimal projectedStockoutValue) { this.projectedStockoutValue = projectedStockoutValue; }
    public BigDecimal getWorkingCapitalDelta() { return workingCapitalDelta; }
    public void setWorkingCapitalDelta(BigDecimal workingCapitalDelta) { this.workingCapitalDelta = workingCapitalDelta; }
    public String getResultJson() { return resultJson; }
    public void setResultJson(String resultJson) { this.resultJson = resultJson; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Instant getCreatedAt() { return createdAt; }
}
