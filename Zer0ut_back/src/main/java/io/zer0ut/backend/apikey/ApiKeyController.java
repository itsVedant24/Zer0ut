package io.zer0ut.backend.apikey;

import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1/api-keys")
public class ApiKeyController {

    private final ApiKeyService apiKeyService;

    public ApiKeyController(ApiKeyService apiKeyService) {
        this.apiKeyService = apiKeyService;
    }

    public record ApiKeyDto(
            String id,
            String name,
            String prefix,
            String scopes,
            int rateLimitPerMin,
            Instant lastUsedAt,
            Instant createdAt,
            Instant revokedAt
    ) {}

    public record CreateKeyRequest(
            @NotBlank @Size(min = 2, max = 100) String name,
            String scopes,
            Integer rateLimitPerMin
    ) {}
    public record CreateKeyResponse(ApiKeyDto apiKey, String rawKey) {}

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<List<ApiKeyDto>>> list() {
        String orgId = TenantPrincipal.current().organizationId();
        List<ApiKeyDto> keys = apiKeyService.listKeys(orgId).stream()
                .map(k -> new ApiKeyDto(
                        k.getId(), k.getName(), k.getPrefix(), k.getScopes(),
                        k.getRateLimitPerMin(), k.getLastUsedAt(), k.getCreatedAt(), k.getRevokedAt()
                ))
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(keys));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<CreateKeyResponse>> create(@Valid @RequestBody CreateKeyRequest req) {
        String orgId = TenantPrincipal.current().organizationId();
        ApiKeyService.GeneratedKey gen = apiKeyService.createKey(orgId, req.name(), req.scopes(), req.rateLimitPerMin());
        ApiKey k = gen.entity();
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(new CreateKeyResponse(
                new ApiKeyDto(
                        k.getId(), k.getName(), k.getPrefix(), k.getScopes(),
                        k.getRateLimitPerMin(), k.getLastUsedAt(), k.getCreatedAt(), k.getRevokedAt()
                ),
                gen.rawKey()
        )));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<Void>> revoke(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        apiKeyService.revokeKey(orgId, id);
        return ResponseEntity.ok(ApiResponse.ok(null));
    }
}
