package io.zer0ut.backend.dlq;

import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/dlq")
public class DlqController {

    private final DlqService dlqService;

    public DlqController(DlqService dlqService) {
        this.dlqService = dlqService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<DlqEvent>>> list() {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(dlqService.list(orgId)));
    }

    @PostMapping("/{id}/replay")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<DlqEvent>> replay(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(dlqService.replay(orgId, id)));
    }

    @PostMapping("/{id}/discard")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<DlqEvent>> discard(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(dlqService.discard(orgId, id)));
    }
}
