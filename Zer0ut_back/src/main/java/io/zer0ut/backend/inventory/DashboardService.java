package io.zer0ut.backend.inventory;

import io.zer0ut.backend.alert.AlertRepository;
import io.zer0ut.backend.alert.AlertType;
import io.zer0ut.backend.billing.InvoiceItemRepository;
import io.zer0ut.backend.billing.InvoiceRepository;
import io.zer0ut.backend.catalog.ProductRepository;
import io.zer0ut.backend.po.PurchaseOrder;
import io.zer0ut.backend.po.PurchaseOrderRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

@Service
public class DashboardService {

    private final ProductRepository productRepository;
    private final InventoryBalanceRepository balanceRepository;
    private final AlertRepository alertRepository;
    private final InventoryLedgerRepository ledgerRepository;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceItemRepository invoiceItemRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;

    public DashboardService(
            ProductRepository productRepository,
            InventoryBalanceRepository balanceRepository,
            AlertRepository alertRepository,
            InventoryLedgerRepository ledgerRepository,
            InvoiceRepository invoiceRepository,
            InvoiceItemRepository invoiceItemRepository,
            PurchaseOrderRepository purchaseOrderRepository
    ) {
        this.productRepository = productRepository;
        this.balanceRepository = balanceRepository;
        this.alertRepository = alertRepository;
        this.ledgerRepository = ledgerRepository;
        this.invoiceRepository = invoiceRepository;
        this.invoiceItemRepository = invoiceItemRepository;
        this.purchaseOrderRepository = purchaseOrderRepository;
    }

    public record KpisDto(
            long activeSkusCount,
            BigDecimal totalSalesAmount,
            long invoicesCount,
            BigDecimal averageOrderValue,
            long openAlertsCount,
            long lowStockAlertsCount,
            long pendingPosCount
    ) {}

    public record DaySalesDto(String day, BigDecimal sales, long orders) {}
    public record CategorySalesDto(String category, BigDecimal sales, long units) {}

    public record WarehouseDistDto(
            String warehouseId,
            String code,
            String name,
            long units,
            BigDecimal value,
            long lowStockCount
    ) {}

    public record RecentLedgerDto(
            String id,
            String type,
            int quantityDelta,
            String referenceType,
            String referenceId,
            Instant createdAt,
            String skuCode,
            String productName,
            String warehouseCode,
            String warehouseName,
            String actorName
    ) {}

    public record DashboardSummaryDto(
            KpisDto kpis,
            List<DaySalesDto> dayWiseSales,
            List<CategorySalesDto> categoryWiseSales,
            List<WarehouseDistDto> warehouseDistribution,
            List<RecentLedgerDto> recentLedger
    ) {}

    @Transactional(readOnly = true)
    public DashboardSummaryDto getSummary(String orgId) {
        long activeSkusCount = productRepository.countByOrganizationIdAndActiveTrue(orgId);
        InvoiceRepository.SalesSummaryProjection salesSummary = invoiceRepository.aggregateSalesSummary(orgId);

        long invoicesCount = salesSummary != null && salesSummary.getInvoicesCount() != null
                ? salesSummary.getInvoicesCount() : 0L;
        BigDecimal totalSales = salesSummary != null && salesSummary.getTotalSales() != null
                ? salesSummary.getTotalSales() : BigDecimal.ZERO;
        BigDecimal avgOrderValue = invoicesCount > 0
                ? totalSales.divide(BigDecimal.valueOf(invoicesCount), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        Map<AlertType, Long> alertCounts = new EnumMap<>(AlertType.class);
        long openAlertsCount = 0;
        for (AlertRepository.AlertTypeCountProjection row : alertRepository.countActiveByType(orgId)) {
            long c = row.getCount() != null ? row.getCount() : 0L;
            alertCounts.put(row.getType(), c);
            openAlertsCount += c;
        }

        long pendingPosCount = purchaseOrderRepository
                .findAllWithSupplier(orgId, PurchaseOrder.Status.DRAFT).size();

        List<DaySalesDto> dayWiseSales = invoiceRepository.aggregateDayWiseSales(orgId).stream()
                .map(d -> new DaySalesDto(
                        d.getDay(),
                        d.getSales() != null ? d.getSales() : BigDecimal.ZERO,
                        d.getOrders() != null ? d.getOrders() : 0L
                ))
                .toList();

        List<CategorySalesDto> categoryWiseSales = invoiceItemRepository.aggregateCategorySales(orgId).stream()
                .map(c -> new CategorySalesDto(
                        c.getCategory(),
                        c.getSales() != null ? c.getSales() : BigDecimal.ZERO,
                        c.getUnits() != null ? c.getUnits() : 0L
                ))
                .toList();

        List<WarehouseDistDto> distribution = balanceRepository.aggregateWarehouseDistribution(orgId).stream()
                .map(w -> new WarehouseDistDto(
                        w.getWarehouseId(),
                        w.getCode(),
                        w.getName(),
                        w.getUnits() != null ? w.getUnits() : 0L,
                        w.getValue() != null ? w.getValue() : BigDecimal.ZERO,
                        w.getLowStockCount() != null ? w.getLowStockCount() : 0L
                ))
                .toList();

        List<RecentLedgerDto> recentLedger = ledgerRepository
                .findRecentByOrganizationId(orgId, PageRequest.of(0, 10))
                .stream()
                .map(l -> new RecentLedgerDto(
                        l.getId(),
                        l.getType().name(),
                        l.getQuantityDelta(),
                        l.getReferenceType(),
                        l.getReferenceId(),
                        l.getCreatedAt(),
                        l.getProduct().getSkuCode(),
                        l.getProduct().getName(),
                        l.getWarehouse().getCode(),
                        l.getWarehouse().getName(),
                        l.getCreatedBy() != null ? l.getCreatedBy().getName() : null
                ))
                .toList();

        KpisDto kpis = new KpisDto(
                activeSkusCount,
                totalSales,
                invoicesCount,
                avgOrderValue,
                openAlertsCount,
                alertCounts.getOrDefault(AlertType.LOW_STOCK, 0L),
                pendingPosCount
        );

        return new DashboardSummaryDto(kpis, dayWiseSales, categoryWiseSales, distribution, recentLedger);
    }
}
