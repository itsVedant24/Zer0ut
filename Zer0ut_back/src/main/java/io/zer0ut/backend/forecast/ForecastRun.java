package io.zer0ut.backend.forecast;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "forecast_runs")
public class ForecastRun {

    public enum Status { RUNNING, COMPLETED, FAILED }

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "organization_id", nullable = false, length = 64)
    private String organizationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private Status status = Status.RUNNING;

    @Column(name = "model_version", nullable = false, length = 64)
    private String modelVersion = "zer0ut-seasonal-v1";

    @Column(name = "horizon_days", nullable = false)
    private int horizonDays = 14;

    @Column(precision = 6, scale = 2)
    private BigDecimal mape;

    @Column(precision = 6, scale = 2)
    private BigDecimal wape;

    @Column(name = "triggered_by", length = 64)
    private String triggeredBy;

    @Column(name = "started_at", nullable = false, updatable = false)
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @PrePersist
    void prePersist() {
        if (this.id == null) this.id = "frn_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        if (this.startedAt == null) this.startedAt = Instant.now();
    }

    public String getId() { return id; }
    public String getOrganizationId() { return organizationId; }
    public void setOrganizationId(String organizationId) { this.organizationId = organizationId; }
    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }
    public String getModelVersion() { return modelVersion; }
    public void setModelVersion(String modelVersion) { this.modelVersion = modelVersion; }
    public int getHorizonDays() { return horizonDays; }
    public void setHorizonDays(int horizonDays) { this.horizonDays = horizonDays; }
    public BigDecimal getMape() { return mape; }
    public void setMape(BigDecimal mape) { this.mape = mape; }
    public BigDecimal getWape() { return wape; }
    public void setWape(BigDecimal wape) { this.wape = wape; }
    public String getTriggeredBy() { return triggeredBy; }
    public void setTriggeredBy(String triggeredBy) { this.triggeredBy = triggeredBy; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
}
