package io.zer0ut.backend.po;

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
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/purchase-orders")
public class PurchaseOrderController {

    private final PurchaseOrderRepository poRepository;
    private final PurchaseOrderItemRepository poItemRepository;
    private final PurchaseOrderService poService;

    public PurchaseOrderController(
            PurchaseOrderRepository poRepository,
            PurchaseOrderItemRepository poItemRepository,
            PurchaseOrderService poService
    ) {
        this.poRepository = poRepository;
        this.poItemRepository = poItemRepository;
        this.poService = poService;
    }

    public record PoItemDto(
            String id,
            String skuCode,
            String productName,
            String warehouseCode,
            int requestedQty,
            int moqApplied,
            int casePackApplied,
            int orderedQty,
            int receivedQty,
            BigDecimal unitCost,
            String adjustmentReason
    ) {}

    public record PoDto(
            String id,
            String poNumber,
            PurchaseOrder.Status status,
            String supplierId,
            String supplierName,
            String supplierEmail,
            BigDecimal totalAmount,
            String notes,
            Instant approvedAt,
            Instant sentAt,
            Instant createdAt,
            List<PoItemDto> items
    ) {}

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<PoDto>>> list(
            @RequestParam(defaultValue = "ALL") String status
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        PurchaseOrder.Status statusParam = "ALL".equalsIgnoreCase(status)
                ? null
                : PurchaseOrder.Status.valueOf(status.toUpperCase());

        List<PurchaseOrder> pos = poRepository.findAllWithSupplier(orgId, statusParam);
        List<String> poIds = pos.stream().map(PurchaseOrder::getId).toList();
        Map<String, List<PoItemDto>> itemsByPo = poIds.isEmpty()
                ? Map.of()
                : poItemRepository.findByPoIdsWithDetails(poIds).stream()
                        .collect(Collectors.groupingBy(
                                i -> i.getPurchaseOrder().getId(),
                                Collectors.mapping(i -> new PoItemDto(
                                        i.getId(),
                                        i.getProduct().getSkuCode(),
                                        i.getProduct().getName(),
                                        i.getWarehouse().getCode(),
                                        i.getRequestedQty(),
                                        i.getMoqApplied(),
                                        i.getCasePackApplied(),
                                        i.getOrderedQty(),
                                        i.getReceivedQty(),
                                        i.getUnitCost(),
                                        i.getAdjustmentReason()
                                ), Collectors.toList())
                        ));

        List<PoDto> dtos = pos.stream()
                .map(po -> new PoDto(
                        po.getId(),
                        po.getPoNumber(),
                        po.getStatus(),
                        po.getSupplier().getId(),
                        po.getSupplier().getName(),
                        po.getSupplier().getEmail(),
                        po.getTotalAmount(),
                        po.getNotes(),
                        po.getApprovedAt(),
                        po.getSentAt(),
                        po.getCreatedAt(),
                        itemsByPo.getOrDefault(po.getId(), List.of())
                ))
                .toList();

        return ResponseEntity.ok(ApiResponse.ok(dtos));
    }

    @PostMapping("/generate-drafts")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> generateDrafts() {
        String orgId = TenantPrincipal.current().organizationId();
        List<PurchaseOrder> created = poService.generateDrafts(orgId);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(Map.of("createdCount", created.size())));
    }

    @PostMapping("/{id}/approve-send")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> approveAndSend(@PathVariable String id) {
        TenantPrincipal p = TenantPrincipal.current();
        PurchaseOrder po = poService.approveAndSend(p.organizationId(), id, p.userId());
        return ResponseEntity.ok(ApiResponse.ok(Map.of("id", po.getId(), "status", po.getStatus())));
    }

    @PostMapping("/{id}/receive")
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> markReceived(@PathVariable String id) {
        TenantPrincipal p = TenantPrincipal.current();
        PurchaseOrder po = poService.markReceived(p.organizationId(), id, p.userId());
        return ResponseEntity.ok(ApiResponse.ok(Map.of("id", po.getId(), "status", po.getStatus())));
    }
}
