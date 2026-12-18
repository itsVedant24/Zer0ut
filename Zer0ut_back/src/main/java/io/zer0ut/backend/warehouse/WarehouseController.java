package io.zer0ut.backend.warehouse;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/v1/warehouses")
public class WarehouseController {

    private final WarehouseRepository warehouseRepository;

    public WarehouseController(WarehouseRepository warehouseRepository) {
        this.warehouseRepository = warehouseRepository;
    }

    public record WarehouseDto(String id, String name, String code, String location, boolean isActive, Instant createdAt) {}

    public record CreateWarehouseRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Size(max = 32) String code,
            @Size(max = 200) String location,
            Boolean isActive
    ) {}

    public record UpdateWarehouseRequest(
            @Size(min = 1, max = 120) String name,
            @Size(max = 200) String location,
            Boolean isActive
    ) {}

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<WarehouseDto>>> list() {
        String orgId = TenantPrincipal.current().organizationId();
        List<WarehouseDto> items = warehouseRepository.findAllByOrganizationIdOrderByCreatedAtAsc(orgId).stream()
                .map(WarehouseController::toDto)
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(items));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    @Transactional
    public ResponseEntity<ApiResponse<WarehouseDto>> create(@Valid @RequestBody CreateWarehouseRequest req) {
        String orgId = TenantPrincipal.current().organizationId();
        String code = req.code().trim().toUpperCase();
        if (warehouseRepository.existsByOrganizationIdAndCodeIgnoreCase(orgId, code)) {
            throw ApiException.conflict("Warehouse with code \"" + code + "\" already exists");
        }

        Warehouse wh = new Warehouse();
        wh.setOrganizationId(orgId);
        wh.setName(req.name().trim());
        wh.setCode(code);
        wh.setLocation(req.location() != null ? req.location().trim() : "");
        wh.setActive(req.isActive() == null || req.isActive());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(toDto(warehouseRepository.save(wh))));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    @Transactional
    public ResponseEntity<ApiResponse<WarehouseDto>> update(
            @PathVariable String id,
            @Valid @RequestBody UpdateWarehouseRequest req
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        Warehouse wh = warehouseRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Warehouse not found"));

        if (req.name() != null) wh.setName(req.name().trim());
        if (req.location() != null) wh.setLocation(req.location().trim());
        if (req.isActive() != null) wh.setActive(req.isActive());
        return ResponseEntity.ok(ApiResponse.ok(toDto(warehouseRepository.save(wh))));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<WarehouseDto>> deactivate(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        Warehouse wh = warehouseRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Warehouse not found"));
        wh.setActive(false);
        return ResponseEntity.ok(ApiResponse.ok(toDto(warehouseRepository.save(wh))));
    }

    private static WarehouseDto toDto(Warehouse w) {
        return new WarehouseDto(w.getId(), w.getName(), w.getCode(), w.getLocation(), w.isActive(), w.getCreatedAt());
    }
}
