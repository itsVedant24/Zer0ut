package io.zer0ut.backend.catalog;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import io.zer0ut.backend.inventory.InventoryBalance;
import io.zer0ut.backend.inventory.InventoryBalance;
import io.zer0ut.backend.inventory.InventoryBalanceRepository;
import io.zer0ut.backend.supplier.Supplier;
import io.zer0ut.backend.supplier.SupplierRepository;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/products")
public class ProductController {

    private final ProductRepository productRepository;
    private final SupplierRepository supplierRepository;
    private final InventoryBalanceRepository balanceRepository;

    public ProductController(
            ProductRepository productRepository,
            SupplierRepository supplierRepository,
            InventoryBalanceRepository balanceRepository
    ) {
        this.productRepository = productRepository;
        this.supplierRepository = supplierRepository;
        this.balanceRepository = balanceRepository;
    }

    public record BalanceDto(String warehouseId, String warehouseCode, String warehouseName, int onHandQty, int availableQty) {}
    public record SupplierRefDto(String id, String name) {}
    public record ProductDto(
            String id,
            String skuCode,
            String barcode,
            String hsnCode,
            String name,
            String category,
            BigDecimal unitCost,
            BigDecimal sellingPrice,
            int reorderPointStatic,
            int deadStockDaysThreshold,
            boolean hasExpiry,
            boolean isActive,
            SupplierRefDto supplier,
            List<BalanceDto> inventoryBalances
    ) {}

    public record PagedProductsDto(
            List<ProductDto> products,
            List<String> categories,
            int page,
            int pageSize,
            long total,
            int totalPages
    ) {}

    public record CreateProductRequest(
            @NotBlank @Size(max = 64) String skuCode,
            @Size(max = 128) String barcode,
            @Size(max = 32) String hsnCode,
            @NotBlank @Size(max = 200) String name,
            @Size(max = 80) String category,
            @DecimalMin("0") BigDecimal unitCost,
            @DecimalMin("0") BigDecimal sellingPrice,
            String supplierId,
            @Min(0) Integer reorderPointStatic,
            @Min(1) Integer deadStockDaysThreshold,
            Boolean hasExpiry,
            Boolean isActive
    ) {}

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<PagedProductsDto>> list(
            @RequestParam(defaultValue = "") String search,
            @RequestParam(defaultValue = "ALL") String category,
            @RequestParam(defaultValue = "ALL") String warehouseId,
            @RequestParam(defaultValue = "active") String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));

        Boolean activeOnly = switch (status.toLowerCase()) {
            case "active" -> Boolean.TRUE;
            case "inactive" -> Boolean.FALSE;
            default -> null;
        };

        String trimmedSearch = search != null ? search.trim() : "";
        String categoryParam = "ALL".equalsIgnoreCase(category) || category == null || category.isBlank() ? "" : category.trim();
        String whParam = "ALL".equalsIgnoreCase(warehouseId) || warehouseId == null || warehouseId.isBlank() ? "" : warehouseId.trim();

        Specification<Product> spec = (root, query, cb) -> {
            if (query != null && !Long.class.equals(query.getResultType()) && !long.class.equals(query.getResultType())) {
                root.fetch("supplier", JoinType.LEFT);
            }

            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organizationId"), orgId));

            if (activeOnly != null) {
                predicates.add(cb.equal(root.get("active"), activeOnly));
            }
            if (!categoryParam.isEmpty()) {
                predicates.add(cb.equal(root.get("category"), categoryParam));
            }
            if (!trimmedSearch.isEmpty()) {
                String pattern = "%" + trimmedSearch.toLowerCase() + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("skuCode")), pattern),
                        cb.like(cb.lower(root.get("name")), pattern),
                        cb.and(
                                cb.isNotNull(root.get("barcode")),
                                cb.like(cb.lower(root.get("barcode")), pattern)
                        )
                ));
            }
            if (!whParam.isEmpty() && query != null) {
                Subquery<Integer> sq = query.subquery(Integer.class);
                Root<InventoryBalance> bal = sq.from(InventoryBalance.class);
                sq.select(cb.literal(1)).where(
                        cb.equal(bal.get("product").get("id"), root.get("id")),
                        cb.equal(bal.get("warehouse").get("id"), whParam)
                );
                predicates.add(cb.exists(sq));
            }

            return cb.and(predicates.toArray(new Predicate[0]));
        };

        Page<Product> resultPage = productRepository.findAll(
                spec,
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.ASC, "skuCode"))
        );

        List<String> productIds = resultPage.getContent().stream().map(Product::getId).toList();
        Map<String, List<BalanceDto>> balancesByProduct = productIds.isEmpty()
                ? Map.of()
                : balanceRepository.findByProductIdsWithWarehouse(orgId, productIds, whParam).stream()
                        .collect(Collectors.groupingBy(
                                b -> b.getProduct().getId(),
                                Collectors.mapping(b -> new BalanceDto(
                                        b.getWarehouse().getId(),
                                        b.getWarehouse().getCode(),
                                        b.getWarehouse().getName(),
                                        b.getOnHandQty(),
                                        b.getAvailableQty()
                                ), Collectors.toList())
                        ));

        List<ProductDto> dtos = resultPage.getContent().stream()
                .map(p -> toDto(p, balancesByProduct.getOrDefault(p.getId(), List.of())))
                .toList();

        List<String> categories = productRepository.findDistinctCategories(orgId);

        return ResponseEntity.ok(ApiResponse.ok(new PagedProductsDto(
                dtos,
                categories,
                safePage + 1,
                safeSize,
                resultPage.getTotalElements(),
                Math.max(1, resultPage.getTotalPages())
        )));
    }

    @GetMapping("/lookup")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<Map<String, Object>>> lookupByCode(
            @RequestParam(value = "code", required = false) String code
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        String norm = code != null ? code.trim() : "";
        if (norm.isEmpty()) {
            return ResponseEntity.ok(ApiResponse.ok(Map.of("exists", false)));
        }
        Optional<Product> match = productRepository.findByOrganizationIdAndBarcodeIgnoreCase(orgId, norm)
                .or(() -> productRepository.findByOrganizationIdAndSkuCodeIgnoreCase(orgId, norm));
        if (match.isEmpty()) {
            return ResponseEntity.ok(ApiResponse.ok(Map.of("exists", false)));
        }
        Product p = match.get();
        List<BalanceDto> balances = balanceRepository.findByProductIdsWithWarehouse(orgId, List.of(p.getId()), "")
                .stream()
                .map(b -> new BalanceDto(
                        b.getWarehouse().getId(),
                        b.getWarehouse().getCode(),
                        b.getWarehouse().getName(),
                        b.getOnHandQty(),
                        b.getAvailableQty()
                ))
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(Map.of(
                "exists", true,
                "product", toDto(p, balances)
        )));
    }

    @GetMapping("/resolve")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<ProductDto>> resolveByCode(
            @RequestParam(value = "code", required = false) String code
    ) {
        String orgId = TenantPrincipal.current().organizationId();
        String norm = code != null ? code.trim() : "";
        if (norm.isEmpty()) {
            throw ApiException.badRequest("Code query parameter is required");
        }
        Product p = productRepository.findByOrganizationIdAndBarcodeIgnoreCase(orgId, norm)
                .or(() -> productRepository.findByOrganizationIdAndSkuCodeIgnoreCase(orgId, norm))
                .orElseThrow(() -> ApiException.notFound("No product found for code: " + norm));
        List<BalanceDto> balances = balanceRepository.findByProductIdsWithWarehouse(orgId, List.of(p.getId()), "")
                .stream()
                .map(b -> new BalanceDto(
                        b.getWarehouse().getId(),
                        b.getWarehouse().getCode(),
                        b.getWarehouse().getName(),
                        b.getOnHandQty(),
                        b.getAvailableQty()
                ))
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(toDto(p, balances)));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    @Transactional
    public ResponseEntity<ApiResponse<ProductDto>> create(@Valid @RequestBody CreateProductRequest req) {
        String orgId = TenantPrincipal.current().organizationId();
        String sku = req.skuCode().trim().toUpperCase();
        if (productRepository.existsByOrganizationIdAndSkuCodeIgnoreCase(orgId, sku)) {
            throw ApiException.conflict("SKU \"" + sku + "\" already exists");
        }
        String barcode = req.barcode() != null && !req.barcode().isBlank() ? req.barcode().trim() : null;
        if (barcode != null) {
            productRepository.findByOrganizationIdAndBarcodeIgnoreCase(orgId, barcode)
                    .or(() -> productRepository.findByOrganizationIdAndSkuCodeIgnoreCase(orgId, barcode))
                    .ifPresent(existing -> {
                        throw ApiException.conflict("Barcode \"" + barcode + "\" already exists: "
                                + existing.getName() + " (" + existing.getSkuCode() + ")");
                    });
        }

        Supplier supplier = null;
        if (req.supplierId() != null && !req.supplierId().isBlank()) {
            supplier = supplierRepository.findByIdAndOrganizationId(req.supplierId(), orgId)
                    .orElseThrow(() -> ApiException.notFound("Supplier not found"));
        }

        Product p = new Product();
        p.setOrganizationId(orgId);
        p.setSkuCode(sku);
        p.setBarcode(barcode);
        p.setHsnCode(req.hsnCode() != null ? req.hsnCode().trim() : "");
        p.setName(req.name().trim());
        p.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim() : "General");
        p.setUnitCost(req.unitCost() != null ? req.unitCost() : BigDecimal.ZERO);
        p.setSellingPrice(req.sellingPrice() != null ? req.sellingPrice() : BigDecimal.ZERO);
        p.setSupplier(supplier);
        p.setReorderPointStatic(req.reorderPointStatic() != null ? req.reorderPointStatic() : 10);
        p.setDeadStockDaysThreshold(req.deadStockDaysThreshold() != null ? req.deadStockDaysThreshold() : 60);
        p.setHasExpiry(Boolean.TRUE.equals(req.hasExpiry()));
        p.setActive(req.isActive() == null || req.isActive());

        Product saved = productRepository.save(p);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(toDto(saved, List.of())));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public ResponseEntity<ApiResponse<ProductDto>> deactivate(@PathVariable String id) {
        String orgId = TenantPrincipal.current().organizationId();
        Product p = productRepository.findByIdAndOrganizationId(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Product not found"));
        p.setActive(false);
        return ResponseEntity.ok(ApiResponse.ok(toDto(productRepository.save(p), List.of())));
    }

    private static ProductDto toDto(Product p, List<BalanceDto> balances) {
        SupplierRefDto sup = p.getSupplier() != null
                ? new SupplierRefDto(p.getSupplier().getId(), p.getSupplier().getName())
                : null;
        return new ProductDto(
                p.getId(), p.getSkuCode(), p.getBarcode(), p.getHsnCode(), p.getName(), p.getCategory(),
                p.getUnitCost(), p.getSellingPrice(), p.getReorderPointStatic(),
                p.getDeadStockDaysThreshold(), p.isHasExpiry(), p.isActive(),
                sup, balances
        );
    }
}
