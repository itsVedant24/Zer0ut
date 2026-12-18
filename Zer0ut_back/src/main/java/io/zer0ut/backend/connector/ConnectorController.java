package io.zer0ut.backend.connector;

import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1/connectors")
public class ConnectorController {

    private final ConnectorService connectorService;

    public ConnectorController(ConnectorService connectorService) {
        this.connectorService = connectorService;
    }

    public record ConnectorDto(
            String id,
            Connector.Type type,
            String name,
            Connector.Status status,
            String maskedCredentials,
            Instant lastSyncAt,
            String lastSyncStatus,
            Instant createdAt
    ) {}

    public record CreateConnectorRequest(
            @NotNull Connector.Type type,
            @NotBlank String name,
            String configJson,
            String credentials
    ) {}

    @GetMapping
    public ResponseEntity<ApiResponse<List<ConnectorDto>>> list() {
        String orgId = TenantPrincipal.current().organizationId();
        List<ConnectorDto> dtos = connectorService.list(orgId).stream()
                .map(ConnectorController::toDto)
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(dtos));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<ConnectorDto>> create(@Valid @RequestBody CreateConnectorRequest req) {
        String orgId = TenantPrincipal.current().organizationId();
        Connector c = connectorService.create(orgId, req.type(), req.name(), req.configJson(), req.credentials());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(toDto(c)));
    }

    @PostMapping("/{id}/sync")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<ConnectorDto>> sync(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(toDto(connectorService.triggerSync(orgId, id))));
    }

    private static ConnectorDto toDto(Connector c) {
        return new ConnectorDto(
                c.getId(), c.getType(), c.getName(), c.getStatus(),
                c.getEncryptedCredentials(), c.getLastSyncAt(), c.getLastSyncStatus(), c.getCreatedAt()
        );
    }
}
