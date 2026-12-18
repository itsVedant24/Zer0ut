package io.zer0ut.backend.alert;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/alerts")
public class AlertController {

    private final AlertRepository alertRepository;
    private final AlertEvaluationService alertEvaluationService;

    public AlertController(AlertRepository alertRepository, AlertEvaluationService alertEvaluationService) {
        this.alertRepository = alertRepository;
        this.alertEvaluationService = alertEvaluationService;
    }

    public record AlertDto(
            String id,
            AlertType type,
            AlertSeverity severity,
            String message,
            AlertStatus status,
            Instant createdAt,
            Instant resolvedAt,
            String skuCode,
            String productName,
            String warehouseCode,
            String warehouseName
    ) {}

    public record UpdateAlertRequest(@NotNull AlertStatus status) {}

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<AlertDto>>> list(
            @RequestParam(defaultValue = "ALL") String status,
            @RequestParam(defaultValue = "ALL") String type,
            @RequestParam(defaultValue = "ALL") String severity
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        AlertStatus statusParam = "ALL".equalsIgnoreCase(status) ? null : AlertStatus.valueOf(status.toUpperCase());
        AlertType typeParam = "ALL".equalsIgnoreCase(type) ? null : AlertType.valueOf(type.toUpperCase());
        AlertSeverity sevParam = "ALL".equalsIgnoreCase(severity) ? null : AlertSeverity.valueOf(severity.toUpperCase());

        List<AlertDto> alerts = alertRepository
                .searchAlerts(orgId, statusParam, typeParam, sevParam, PageRequest.of(0, 200))
                .stream()
                .map(AlertController::toDto)
                .toList();

        return ResponseEntity.ok(ApiResponse.ok(alerts));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    @Transactional
    public ResponseEntity<ApiResponse<AlertDto>> updateStatus(
            @PathVariable String id,
            @Valid @RequestBody UpdateAlertRequest req
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        Alert alert = alertRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Alert not found"));

        alert.setStatus(req.status());
        alert.setResolvedAt(req.status() == AlertStatus.RESOLVED ? Instant.now() : null);
        return ResponseEntity.ok(ApiResponse.ok(toDto(alertRepository.save(alert))));
    }

    @PostMapping("/scan")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> scan() {
        String orgId = TenantPrincipal.current().organizationId();
        int evaluated = alertEvaluationService.scanOrganizationAlerts(orgId);
        return ResponseEntity.ok(ApiResponse.ok(Map.of("evaluatedCount", evaluated)));
    }

    private static AlertDto toDto(Alert a) {
        return new AlertDto(
                a.getId(), a.getType(), a.getSeverity(), a.getMessage(), a.getStatus(),
                a.getCreatedAt(), a.getResolvedAt(),
                a.getProduct().getSkuCode(), a.getProduct().getName(),
                a.getWarehouse() != null ? a.getWarehouse().getCode() : null,
                a.getWarehouse() != null ? a.getWarehouse().getName() : null
        );
    }
}
