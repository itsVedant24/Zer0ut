package io.zer0ut.backend.supplier;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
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
@RequestMapping("/api/v1/suppliers")
public class SupplierController {

    private final SupplierRepository supplierRepository;

    public SupplierController(SupplierRepository supplierRepository) {
        this.supplierRepository = supplierRepository;
    }

    public record SupplierDto(
            String id,
            String name,
            String contactName,
            String email,
            String phone,
            int leadTimeDays,
            int moqDefault,
            Instant createdAt
    ) {}

    public record CreateSupplierRequest(
            @NotBlank @Size(max = 120) String name,
            @Size(max = 120) String contactName,
            @Size(max = 255) String email,
            @Size(max = 40) String phone,
            @Min(0) Integer leadTimeDays,
            @Min(1) Integer moqDefault
    ) {}

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<SupplierDto>>> list() {
        String orgId = TenantPrincipal.current().organizationId();
        List<SupplierDto> items = supplierRepository.findAllByOrganizationIdOrderByNameAsc(orgId).stream()
                .map(SupplierController::toDto)
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(items));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    @Transactional
    public ResponseEntity<ApiResponse<SupplierDto>> create(@Valid @RequestBody CreateSupplierRequest req) {
        String orgId = TenantPrincipal.current().organizationId();
        Supplier s = new Supplier();
        s.setOrganizationId(orgId);
        s.setName(req.name().trim());
        s.setContactName(req.contactName() != null ? req.contactName().trim() : "");
        s.setEmail(req.email() != null ? req.email().trim() : "");
        s.setPhone(req.phone() != null ? req.phone().trim() : "");
        s.setLeadTimeDays(req.leadTimeDays() != null ? req.leadTimeDays() : 7);
        s.setMoqDefault(req.moqDefault() != null ? req.moqDefault() : 10);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(toDto(supplierRepository.save(s))));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        Supplier s = supplierRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Supplier not found"));
        supplierRepository.delete(s);
        return ResponseEntity.ok(ApiResponse.ok(null));
    }

    private static SupplierDto toDto(Supplier s) {
        return new SupplierDto(
                s.getId(), s.getName(), s.getContactName(), s.getEmail(),
                s.getPhone(), s.getLeadTimeDays(), s.getMoqDefault(), s.getCreatedAt()
        );
    }
}
