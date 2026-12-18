package io.zer0ut.backend.enterprise;

import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/enterprise")
@PreAuthorize("hasRole('ADMIN')")
public class EnterpriseController {

    private final RebalancingRecommendationRepository rebalanceRepo;
    private final RebalancingService rebalancingService;
    private final SimulationRunRepository simulationRepo;
    private final SimulationService simulationService;
    private final AnalyticsService analyticsService;
    private final ComplianceService complianceService;

    public EnterpriseController(
            RebalancingRecommendationRepository rebalanceRepo,
            RebalancingService rebalancingService,
            SimulationRunRepository simulationRepo,
            SimulationService simulationService,
            AnalyticsService analyticsService,
            ComplianceService complianceService
    ) {
        this.rebalanceRepo = rebalanceRepo;
        this.rebalancingService = rebalancingService;
        this.simulationRepo = simulationRepo;
        this.simulationService = simulationService;
        this.analyticsService = analyticsService;
        this.complianceService = complianceService;
    }

    public record RebalanceDto(
            String id,
            String skuCode,
            String productName,
            String sourceWarehouseCode,
            String targetWarehouseCode,
            int recommendedQty,
            BigDecimal estimatedTransferCost,
            int transitDays,
            String reason,
            RebalancingRecommendation.Status status,
            Instant createdAt
    ) {}

    public record SimulationRequest(
            String name,
            Integer leadTimeDeltaDays,
            BigDecimal demandMultiplier,
            BigDecimal serviceLevelOverride
    ) {}

    public record SsoRequest(
            SsoConfig.Provider provider,
            String domain,
            String issuerUrl,
            String clientId,
            String metadataUrl,
            boolean enabled
    ) {}

    @GetMapping("/rebalancing")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<RebalanceDto>>> listRebalancing(
            @RequestParam(defaultValue = "PENDING") String status
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        RebalancingRecommendation.Status s = "ALL".equalsIgnoreCase(status)
                ? null
                : RebalancingRecommendation.Status.valueOf(status.toUpperCase());
        List<RebalanceDto> items = rebalanceRepo.findAllWithDetails(orgId, s).stream()
                .map(r -> new RebalanceDto(
                        r.getId(), r.getProduct().getSkuCode(), r.getProduct().getName(),
                        r.getSourceWarehouse().getCode(), r.getTargetWarehouse().getCode(),
                        r.getRecommendedQty(), r.getEstimatedTransferCost(), r.getTransitDays(),
                        r.getReason(), r.getStatus(), r.getCreatedAt()
                ))
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(items));
    }

    @PostMapping("/rebalancing/evaluate")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> evaluateRebalancing() {
        String orgId = TenantPrincipal.current().organizationId();
        List<RebalancingRecommendation> created = rebalancingService.evaluateAndGenerate(orgId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(Map.of("createdCount", created.size())));
    }

    @PostMapping("/rebalancing/{id}/execute")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> executeRebalance(@PathVariable String id) {
        TenantPrincipal p = TenantPrincipal.current();
        RebalancingRecommendation rec = rebalancingService.executeTransfer(p.organizationId(), id, p.userId());
        return ResponseEntity.ok(ApiResponse.ok(Map.of("id", rec.getId(), "status", rec.getStatus())));
    }

    @GetMapping("/simulations")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<SimulationRun>>> listSimulations() {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(simulationRepo.findTop20ByOrganizationIdOrderByCreatedAtDesc(orgId)));
    }

    @PostMapping("/simulations")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<SimulationRun>> runSimulation(@RequestBody SimulationRequest req) {
        TenantPrincipal p = TenantPrincipal.current();
        SimulationRun run = simulationService.runWhatIf(
                p.organizationId(),
                p.userId(),
                req.name(),
                req.leadTimeDeltaDays() != null ? req.leadTimeDeltaDays() : 0,
                req.demandMultiplier() != null ? req.demandMultiplier() : BigDecimal.ONE,
                req.serviceLevelOverride()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(run));
    }

    @GetMapping("/analytics")
    public ResponseEntity<ApiResponse<AnalyticsService.AnalyticsSummaryDto>> analytics() {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(analyticsService.computeOrganizationAnalytics(orgId)));
    }

    @GetMapping("/sso")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<SsoConfig>> getSso() {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(complianceService.getOrDefaultSso(orgId)));
    }

    @PutMapping("/sso")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<SsoConfig>> saveSso(@RequestBody SsoRequest req) {
        TenantPrincipal p = TenantPrincipal.current();
        SsoConfig saved = complianceService.saveSso(
                p.organizationId(),
                req.provider() != null ? req.provider() : SsoConfig.Provider.OIDC,
                req.domain(),
                req.issuerUrl(),
                req.clientId(),
                req.metadataUrl(),
                req.enabled(),
                p.userId(),
                p.email()
        );
        return ResponseEntity.ok(ApiResponse.ok(saved));
    }

    @GetMapping("/audit-logs")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<ComplianceAuditLog>>> auditLogs() {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(complianceService.listAuditLogs(orgId)));
    }
}
