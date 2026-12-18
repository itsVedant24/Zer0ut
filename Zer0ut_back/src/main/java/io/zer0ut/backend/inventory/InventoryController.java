package io.zer0ut.backend.inventory;

import io.zer0ut.backend.catalog.ProductRepository;
import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import io.zer0ut.backend.warehouse.WarehouseRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
public class InventoryController {

    private final DashboardService dashboardService;
    private final LedgerService ledgerService;
    private final InventoryLedgerRepository ledgerRepository;
    private final InventoryBalanceRepository balanceRepository;
    private final ProductRepository productRepository;
    private final WarehouseRepository warehouseRepository;

    public InventoryController(
            DashboardService dashboardService,
            LedgerService ledgerService,
            InventoryLedgerRepository ledgerRepository,
            InventoryBalanceRepository balanceRepository,
            ProductRepository productRepository,
            WarehouseRepository warehouseRepository
    ) {
        this.dashboardService = dashboardService;
        this.ledgerService = ledgerService;
        this.ledgerRepository = ledgerRepository;
        this.balanceRepository = balanceRepository;
        this.productRepository = productRepository;
        this.warehouseRepository = warehouseRepository;
    }

    public record LedgerEventRequest(
            String productId,
            String skuCode,
            String warehouseId,
            String warehouseCode,
            @NotNull LedgerEventType type,
            @NotNull Integer quantityDelta,
            String batchNumber,
            Instant expiryDate,
            @Size(max = 40) String referenceType,
            @Size(max = 80) String referenceId,
            @Size(max = 500) String notes
    ) {}

    public record TransferRequest(
            @NotBlank String productId,
            @NotBlank String fromWarehouseId,
            @NotBlank String toWarehouseId,
            @NotNull @Min(1) Integer quantity,
            @Size(max = 500) String notes
    ) {}

    public record LedgerEntryDto(
            String id,
            LedgerEventType type,
            int quantityDelta,
            String referenceType,
            String referenceId,
            String notes,
            Instant createdAt,
            String productId,
            String skuCode,
            String productName,
            String warehouseId,
            String warehouseCode,
            String warehouseName,
            String actorName
    ) {}

    public record PagedLedgerDto(
            List<LedgerEntryDto> entries,
            int page,
            int pageSize,
            long total,
            int totalPages
    ) {}

    public record InventoryItemDto(
            String productId,
            String skuCode,
            String productName,
            String warehouseId,
            String warehouseCode,
            String warehouseName,
            int onHandQty,
            int reservedQty,
            int availableQty,
            int reorderPointStatic,
            Instant lastUpdatedAt
    ) {}

    @GetMapping("/dashboard/summary")
    public ResponseEntity<ApiResponse<DashboardService.DashboardSummaryDto>> dashboardSummary() {
        String orgId = TenantPrincipal.current().organizationId();
        return ResponseEntity.ok(ApiResponse.ok(dashboardService.getSummary(orgId)));
    }

    @GetMapping("/inventory")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<InventoryItemDto>>> listInventory(
            @RequestParam(required = false) String warehouseCode,
            @RequestParam(required = false) String skuCode
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        String whParam = warehouseCode != null && !warehouseCode.isBlank() ? warehouseCode.trim() : null;
        String skuParam = skuCode != null && !skuCode.isBlank() ? skuCode.trim() : null;

        List<InventoryItemDto> items = balanceRepository.findAllForApiV1(orgId, whParam, skuParam).stream()
                .map(b -> new InventoryItemDto(
                        b.getProduct().getId(),
                        b.getProduct().getSkuCode(),
                        b.getProduct().getName(),
                        b.getWarehouse().getId(),
                        b.getWarehouse().getCode(),
                        b.getWarehouse().getName(),
                        b.getOnHandQty(),
                        b.getReservedQty(),
                        b.getAvailableQty(),
                        b.getProduct().getReorderPointStatic(),
                        b.getLastUpdatedAt()
                ))
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(items));
    }

    @GetMapping("/ledger")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<PagedLedgerDto>> listLedger(
            @RequestParam(defaultValue = "ALL") String productId,
            @RequestParam(defaultValue = "ALL") String warehouseId,
            @RequestParam(defaultValue = "ALL") String type,
            @RequestParam(required = false) String from,
            @RequestParam(required = false) String to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        String prodParam = "ALL".equalsIgnoreCase(productId) || productId.isBlank() ? null : productId.trim();
        String whParam = "ALL".equalsIgnoreCase(warehouseId) || warehouseId.isBlank() ? null : warehouseId.trim();
        LedgerEventType typeParam = "ALL".equalsIgnoreCase(type) || type.isBlank()
                ? null
                : LedgerEventType.valueOf(type.toUpperCase());

        Instant fromTs = from != null && !from.isBlank()
                ? LocalDate.parse(from).atStartOfDay().toInstant(ZoneOffset.UTC)
                : null;
        Instant toTs = to != null && !to.isBlank()
                ? LocalDate.parse(to).plusDays(1).atStartOfDay().minusNanos(1).toInstant(ZoneOffset.UTC)
                : null;

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));

        Page<InventoryLedger> pageResult = ledgerRepository.searchLedger(
                orgId, prodParam, whParam, typeParam, fromTs, toTs,
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"))
        );

        List<LedgerEntryDto> dtos = pageResult.getContent().stream()
                .map(l -> new LedgerEntryDto(
                        l.getId(),
                        l.getType(),
                        l.getQuantityDelta(),
                        l.getReferenceType(),
                        l.getReferenceId(),
                        l.getNotes(),
                        l.getCreatedAt(),
                        l.getProduct().getId(),
                        l.getProduct().getSkuCode(),
                        l.getProduct().getName(),
                        l.getWarehouse().getId(),
                        l.getWarehouse().getCode(),
                        l.getWarehouse().getName(),
                        l.getCreatedBy() != null ? l.getCreatedBy().getName() : null
                ))
                .toList();

        return ResponseEntity.ok(ApiResponse.ok(new PagedLedgerDto(
                dtos,
                safePage + 1,
                safeSize,
                pageResult.getTotalElements(),
                Math.max(1, pageResult.getTotalPages())
        )));
    }

    @PostMapping("/ledger/events")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Object>> recordEvent(@Valid @RequestBody LedgerEventRequest req) {
        TenantPrincipal principal = TenantPrincipal.current();
        String orgId = principal.organizationId();

        String productId = req.productId();
        if ((productId == null || productId.isBlank()) && req.skuCode() != null && !req.skuCode().isBlank()) {
            String code = req.skuCode().trim();
            productId = productRepository.findByOrganizationIdAndSkuCodeIgnoreCase(orgId, code)
                    .or(() -> productRepository.findByOrganizationIdAndBarcodeIgnoreCase(orgId, code))
                    .orElseThrow(() -> ApiException.notFound("No SKU found for code: " + code))
                    .getId();
        }

        String warehouseId = req.warehouseId();
        if ((warehouseId == null || warehouseId.isBlank()) && req.warehouseCode() != null && !req.warehouseCode().isBlank()) {
            warehouseId = warehouseRepository.findByOrganizationIdAndCodeIgnoreCase(orgId, req.warehouseCode().trim())
                    .orElseThrow(() -> ApiException.notFound("Warehouse \"" + req.warehouseCode() + "\" not found"))
                    .getId();
        }

        if (productId == null || warehouseId == null) {
            throw ApiException.badRequest("Must provide productId/skuCode and warehouseId/warehouseCode");
        }

        LedgerService.LedgerMutationResult res = ledgerService.recordLedgerEvent(new LedgerService.RecordEventCommand(
                orgId,
                productId,
                warehouseId,
                req.type(),
                req.quantityDelta(),
                null,
                req.batchNumber(),
                req.expiryDate(),
                req.referenceType(),
                req.referenceId(),
                req.notes(),
                principal.userId(),
                false
        ));

        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(new InventoryItemDto(
                res.balance().getProduct().getId(),
                res.balance().getProduct().getSkuCode(),
                res.balance().getProduct().getName(),
                res.balance().getWarehouse().getId(),
                res.balance().getWarehouse().getCode(),
                res.balance().getWarehouse().getName(),
                res.balance().getOnHandQty(),
                res.balance().getReservedQty(),
                res.balance().getAvailableQty(),
                res.balance().getProduct().getReorderPointStatic(),
                res.balance().getLastUpdatedAt()
        )));
    }

    @PostMapping("/ledger/transfer")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Object>> transfer(@Valid @RequestBody TransferRequest req) {
        TenantPrincipal principal = TenantPrincipal.current();
        LedgerService.TransferResult res = ledgerService.transferStock(new LedgerService.TransferCommand(
                principal.organizationId(),
                req.productId(),
                req.fromWarehouseId(),
                req.toWarehouseId(),
                req.quantity(),
                req.notes(),
                principal.userId()
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                java.util.Map.of(
                        "transferRefId", res.transferRefId(),
                        "fromAvailableQty", res.fromBalance().getAvailableQty(),
                        "toAvailableQty", res.toBalance().getAvailableQty()
                )
        ));
    }
}
