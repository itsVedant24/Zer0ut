package io.zer0ut.backend;

import io.zer0ut.backend.alert.AlertRepository;
import io.zer0ut.backend.alert.AlertType;
import io.zer0ut.backend.billing.InvoiceItemRepository;
import io.zer0ut.backend.billing.InvoiceRepository;
import io.zer0ut.backend.catalog.ProductRepository;
import io.zer0ut.backend.inventory.DashboardService;
import io.zer0ut.backend.inventory.InventoryBalanceRepository;
import io.zer0ut.backend.inventory.InventoryLedgerRepository;
import io.zer0ut.backend.po.PurchaseOrder;
import io.zer0ut.backend.po.PurchaseOrderRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DashboardServiceTest {

    @Mock private ProductRepository productRepository;
    @Mock private InventoryBalanceRepository balanceRepository;
    @Mock private AlertRepository alertRepository;
    @Mock private InventoryLedgerRepository ledgerRepository;
    @Mock private InvoiceRepository invoiceRepository;
    @Mock private InvoiceItemRepository invoiceItemRepository;
    @Mock private PurchaseOrderRepository purchaseOrderRepository;

    @InjectMocks
    private DashboardService dashboardService;

    @Test
    void getSummary_returnsZeroEmptyStateWhenOrganizationHasNoRecords() {
        when(productRepository.countByOrganizationIdAndActiveTrue("org_empty")).thenReturn(0L);
        when(invoiceRepository.aggregateSalesSummary("org_empty")).thenReturn(null);
        when(alertRepository.countActiveByType("org_empty")).thenReturn(List.of());
        when(purchaseOrderRepository.findAllWithSupplier("org_empty", PurchaseOrder.Status.DRAFT)).thenReturn(List.of());
        when(invoiceRepository.aggregateDayWiseSales("org_empty")).thenReturn(List.of());
        when(invoiceItemRepository.aggregateCategorySales("org_empty")).thenReturn(List.of());
        when(balanceRepository.aggregateWarehouseDistribution("org_empty")).thenReturn(List.of());
        when(ledgerRepository.findRecentByOrganizationId(eq("org_empty"), any(Pageable.class))).thenReturn(List.of());

        DashboardService.DashboardSummaryDto summary = dashboardService.getSummary("org_empty");

        assertThat(summary.kpis().activeSkusCount()).isZero();
        assertThat(summary.kpis().totalSalesAmount()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(summary.kpis().invoicesCount()).isZero();
        assertThat(summary.kpis().averageOrderValue()).isEqualByComparingTo(BigDecimal.ZERO);
        assertThat(summary.dayWiseSales()).isEmpty();
        assertThat(summary.categoryWiseSales()).isEmpty();
    }

    @Test
    void getSummary_aggregatesSalesKpisAndAlertCounts() {
        when(productRepository.countByOrganizationIdAndActiveTrue("org_1")).thenReturn(12L);
        when(invoiceRepository.aggregateSalesSummary("org_1")).thenReturn(new InvoiceRepository.SalesSummaryProjection() {
            @Override public Long getInvoicesCount() { return 5L; }
            @Override public BigDecimal getTotalSales() { return new BigDecimal("25000.00"); }
        });
        when(alertRepository.countActiveByType("org_1")).thenReturn(List.of(
                new AlertRepository.AlertTypeCountProjection() {
                    @Override public AlertType getType() { return AlertType.LOW_STOCK; }
                    @Override public Long getCount() { return 3L; }
                }
        ));
        when(purchaseOrderRepository.findAllWithSupplier("org_1", PurchaseOrder.Status.DRAFT)).thenReturn(List.of());
        when(invoiceRepository.aggregateDayWiseSales("org_1")).thenReturn(List.of());
        when(invoiceItemRepository.aggregateCategorySales("org_1")).thenReturn(List.of());
        when(balanceRepository.aggregateWarehouseDistribution("org_1")).thenReturn(List.of());
        when(ledgerRepository.findRecentByOrganizationId(eq("org_1"), any(Pageable.class))).thenReturn(List.of());

        DashboardService.DashboardSummaryDto summary = dashboardService.getSummary("org_1");

        assertThat(summary.kpis().activeSkusCount()).isEqualTo(12L);
        assertThat(summary.kpis().invoicesCount()).isEqualTo(5L);
        assertThat(summary.kpis().totalSalesAmount()).isEqualByComparingTo("25000.00");
        assertThat(summary.kpis().averageOrderValue()).isEqualByComparingTo("5000.00");
        assertThat(summary.kpis().lowStockAlertsCount()).isEqualTo(3L);
    }
}
