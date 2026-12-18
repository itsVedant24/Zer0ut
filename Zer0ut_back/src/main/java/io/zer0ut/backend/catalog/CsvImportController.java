package io.zer0ut.backend.catalog;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.ApiResponse;
import io.zer0ut.backend.common.TenantPrincipal;
import io.zer0ut.backend.inventory.LedgerEventType;
import io.zer0ut.backend.inventory.LedgerService;
import io.zer0ut.backend.supplier.Supplier;
import io.zer0ut.backend.supplier.SupplierRepository;
import io.zer0ut.backend.warehouse.Warehouse;
import io.zer0ut.backend.warehouse.WarehouseRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.*;

@RestController
@RequestMapping("/api/v1/import/csv")
public class CsvImportController {

    private final ProductRepository productRepository;
    private final WarehouseRepository warehouseRepository;
    private final SupplierRepository supplierRepository;
    private final LedgerService ledgerService;

    public CsvImportController(
            ProductRepository productRepository,
            WarehouseRepository warehouseRepository,
            SupplierRepository supplierRepository,
            LedgerService ledgerService
    ) {
        this.productRepository = productRepository;
        this.warehouseRepository = warehouseRepository;
        this.supplierRepository = supplierRepository;
        this.ledgerService = ledgerService;
    }

    public record CsvImportRequest(
            @NotBlank String csvText,
            String mode
    ) {}

    public record CsvRowData(
            String sku_code,
            String name,
            String category,
            BigDecimal unit_cost,
            BigDecimal selling_price,
            int reorder_point_static,
            int dead_stock_days_threshold,
            boolean has_expiry,
            String warehouse_code,
            Integer initial_qty,
            String supplier_name
    ) {}

    public record ValidRow(int rowNumber, CsvRowData data) {}
    public record RowError(int rowNumber, String skuCode, List<String> issues) {}

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'WAREHOUSE_MANAGER')")
    @Transactional
    public ResponseEntity<ApiResponse<Map<String, Object>>> importCsv(@Valid @RequestBody CsvImportRequest req) {
        String mode = req.mode() != null ? req.mode() : "preview";
        String[] lines = req.csvText().split("\\r?\\n");
        if (lines.length < 2) {
            throw ApiException.badRequest("CSV must include a header row and at least one data row");
        }

        String[] headers = Arrays.stream(lines[0].split(","))
                .map(h -> h.trim().toLowerCase())
                .toArray(String[]::new);
        Map<String, Integer> colIdx = new HashMap<>();
        for (int i = 0; i < headers.length; i++) {
            colIdx.put(headers[i], i);
        }

        List<ValidRow> validRows = new ArrayList<>();
        List<RowError> errors = new ArrayList<>();

        for (int i = 1; i < lines.length; i++) {
            String line = lines[i].trim();
            if (line.isEmpty()) continue;
            String[] cols = line.split(",", -1);
            int rowNum = i + 1;
            List<String> issues = new ArrayList<>();

            String sku = getCol(cols, colIdx, "sku_code");
            String name = getCol(cols, colIdx, "name");
            if (sku.isEmpty()) issues.add("sku_code is required");
            if (name.isEmpty()) issues.add("name is required");

            BigDecimal unitCost = parseDecimal(getCol(cols, colIdx, "unit_cost"), "unit_cost", issues);
            BigDecimal sellingPrice = parseDecimal(getCol(cols, colIdx, "selling_price"), "selling_price", issues);
            int reorder = parseIntOrDefault(getCol(cols, colIdx, "reorder_point_static"), 10, "reorder_point_static", issues);
            int deadDays = parseIntOrDefault(getCol(cols, colIdx, "dead_stock_days_threshold"), 60, "dead_stock_days_threshold", issues);
            Integer initialQty = getCol(cols, colIdx, "initial_qty").isEmpty()
                    ? null
                    : parseIntOrDefault(getCol(cols, colIdx, "initial_qty"), 0, "initial_qty", issues);

            if (!issues.isEmpty()) {
                errors.add(new RowError(rowNum, sku.isEmpty() ? null : sku, issues));
            } else {
                String cat = getCol(cols, colIdx, "category");
                String hasExpStr = getCol(cols, colIdx, "has_expiry").toLowerCase();
                boolean hasExpiry = "true".equals(hasExpStr) || "1".equals(hasExpStr) || "yes".equals(hasExpStr);
                validRows.add(new ValidRow(rowNum, new CsvRowData(
                        sku.toUpperCase(),
                        name,
                        cat.isEmpty() ? "General" : cat,
                        unitCost,
                        sellingPrice,
                        reorder,
                        deadDays,
                        hasExpiry,
                        getCol(cols, colIdx, "warehouse_code"),
                        initialQty,
                        getCol(cols, colIdx, "supplier_name")
                )));
            }
        }

        if ("preview".equalsIgnoreCase(mode)) {
            return ResponseEntity.ok(ApiResponse.ok(Map.of(
                    "mode", "preview",
                    "totalRows", validRows.size() + errors.size(),
                    "validCount", validRows.size(),
                    "errorCount", errors.size(),
                    "validRows", validRows,
                    "errors", errors
            )));
        }

        if (!errors.isEmpty()) {
            throw ApiException.badRequest("CSV has " + errors.size() + " invalid row(s). Fix errors before committing.");
        }

        TenantPrincipal principal = TenantPrincipal.current();
        String orgId = principal.organizationId();
        List<Warehouse> warehouses = warehouseRepository.findAllByOrganizationIdOrderByCreatedAtAsc(orgId);
        Map<String, Warehouse> whByCode = new HashMap<>();
        warehouses.forEach(w -> whByCode.put(w.getCode().toUpperCase(), w));

        int importedSkus = 0;
        int ledgerEventsCreated = 0;
        String batchRef = "CSV-" + System.currentTimeMillis();

        for (ValidRow vr : validRows) {
            CsvRowData d = vr.data();
            Supplier supplier = null;
            if (d.supplier_name() != null && !d.supplier_name().isBlank()) {
                supplier = supplierRepository.findByOrganizationIdAndNameIgnoreCase(orgId, d.supplier_name().trim())
                        .orElseGet(() -> {
                            Supplier s = new Supplier();
                            s.setOrganizationId(orgId);
                            s.setName(d.supplier_name().trim());
                            return supplierRepository.save(s);
                        });
            }

            Product p = productRepository.findByOrganizationIdAndSkuCodeIgnoreCase(orgId, d.sku_code())
                    .orElseGet(() -> {
                        Product np = new Product();
                        np.setOrganizationId(orgId);
                        np.setSkuCode(d.sku_code());
                        return np;
                    });
            p.setName(d.name());
            p.setCategory(d.category());
            p.setUnitCost(d.unit_cost());
            p.setSellingPrice(d.selling_price());
            if (supplier != null) p.setSupplier(supplier);
            p.setReorderPointStatic(d.reorder_point_static());
            p.setDeadStockDaysThreshold(d.dead_stock_days_threshold());
            p.setHasExpiry(d.has_expiry());
            p = productRepository.save(p);
            importedSkus++;

            if (d.initial_qty() != null && d.initial_qty() > 0) {
                Warehouse wh = (d.warehouse_code() != null && !d.warehouse_code().isBlank())
                        ? whByCode.get(d.warehouse_code().trim().toUpperCase())
                        : (warehouses.isEmpty() ? null : warehouses.getFirst());
                if (wh == null) {
                    throw ApiException.badRequest("Row " + vr.rowNumber() + ": Unknown warehouse_code \"" + d.warehouse_code() + "\"");
                }
                ledgerService.recordLedgerEvent(new LedgerService.RecordEventCommand(
                        orgId, p.getId(), wh.getId(), LedgerEventType.STOCK_IN, d.initial_qty(),
                        null, null, null, "CSV_IMPORT", batchRef,
                        "CSV bulk import (row " + vr.rowNumber() + ")", principal.userId(), false
                ));
                ledgerEventsCreated++;
            }
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(Map.of(
                "mode", "commit",
                "importedSkus", importedSkus,
                "ledgerEventsCreated", ledgerEventsCreated
        )));
    }

    private static String getCol(String[] cols, Map<String, Integer> colIdx, String key) {
        Integer idx = colIdx.get(key);
        if (idx == null || idx >= cols.length) return "";
        return cols[idx].trim();
    }

    private static BigDecimal parseDecimal(String raw, String field, List<String> issues) {
        if (raw.isEmpty()) return BigDecimal.ZERO;
        try {
            BigDecimal v = new BigDecimal(raw);
            if (v.compareTo(BigDecimal.ZERO) < 0) issues.add(field + " must be >= 0");
            return v;
        } catch (NumberFormatException e) {
            issues.add(field + " must be a number");
            return BigDecimal.ZERO;
        }
    }

    private static int parseIntOrDefault(String raw, int def, String field, List<String> issues) {
        if (raw.isEmpty()) return def;
        try {
            int v = Integer.parseInt(raw);
            if (v < 0) issues.add(field + " must be >= 0");
            return v;
        } catch (NumberFormatException e) {
            issues.add(field + " must be an integer");
            return def;
        }
    }
}
