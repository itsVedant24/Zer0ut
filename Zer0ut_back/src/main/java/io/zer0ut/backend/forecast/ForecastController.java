package io.zer0ut.backend.forecast;

import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/forecasts")
@PreAuthorize("hasRole('ADMIN')")
public class ForecastController {

    private final ForecastService forecastService;

    public ForecastController(ForecastService forecastService) {
        this.forecastService = forecastService;
    }

    public record RunRequest(Integer horizonDays) {}

    @GetMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> overview() {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(forecastService.getLatestForecastOverview(orgId)));
    }

    @PostMapping("/run")
    public ResponseEntity<ApiResponse<ForecastRun>> run(@RequestBody(required = false) RunRequest req) {
        TenantPrincipal p = TenantPrincipal.current();
        int horizon = req != null && req.horizonDays() != null
                ? Math.min(90, Math.max(1, req.horizonDays()))
                : 14;
        ForecastRun run = forecastService.runForecastForOrg(p.organizationId(), p.userId(), horizon);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(run));
    }

    @PostMapping("/retrain")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> retrain() {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(forecastService.triggerRetrain(orgId)));
    }
}
