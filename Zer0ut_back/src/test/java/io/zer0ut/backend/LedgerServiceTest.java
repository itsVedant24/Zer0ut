package io.zer0ut.backend;

import io.zer0ut.backend.alert.AlertEvaluationService;
import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.catalog.ProductRepository;
import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.inventory.*;
import io.zer0ut.backend.organization.UserRepository;
import io.zer0ut.backend.warehouse.Warehouse;
import io.zer0ut.backend.warehouse.WarehouseRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LedgerServiceTest {

    @Mock private InventoryLedgerRepository ledgerRepository;
    @Mock private InventoryBalanceRepository balanceRepository;
    @Mock private InventoryBatchRepository batchRepository;
    @Mock private ProductRepository productRepository;
    @Mock private WarehouseRepository warehouseRepository;
    @Mock private UserRepository userRepository;
    @Mock private AlertEvaluationService alertEvaluationService;

    @InjectMocks
    private LedgerService ledgerService;

    @Test
    void normalizeSignedDelta_validatesInboundAndOutboundRules() {
        assertThat(LedgerService.normalizeSignedDelta(LedgerEventType.STOCK_IN, 25)).isEqualTo(25);
        assertThat(LedgerService.normalizeSignedDelta(LedgerEventType.RETURN, 4)).isEqualTo(4);
        assertThat(LedgerService.normalizeSignedDelta(LedgerEventType.SALE, 10)).isEqualTo(-10);
        assertThat(LedgerService.normalizeSignedDelta(LedgerEventType.SALE, -10)).isEqualTo(-10);
        assertThat(LedgerService.normalizeSignedDelta(LedgerEventType.ADJUSTMENT, -7)).isEqualTo(-7);

        assertThatThrownBy(() -> LedgerService.normalizeSignedDelta(LedgerEventType.STOCK_IN, -5))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> LedgerService.normalizeSignedDelta(LedgerEventType.SALE, 0))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void computeNextBalance_preventsNegativeStockUnlessAllowed() {
        LedgerService.BalanceState ok = LedgerService.computeNextBalance(50, 10, -40, false);
        assertThat(ok.onHandQty()).isEqualTo(10);
        assertThat(ok.availableQty()).isEqualTo(0);

        assertThatThrownBy(() -> LedgerService.computeNextBalance(5, 0, -6, false))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Insufficient stock");

        assertThatThrownBy(() -> LedgerService.computeNextBalance(20, 15, -6, false))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Insufficient available stock");

        LedgerService.BalanceState allowed = LedgerService.computeNextBalance(5, 0, -8, true);
        assertThat(allowed.onHandQty()).isEqualTo(-3);
    }

    @Test
    void transferStock_createsPairedEntriesWithMatchingReferenceId() {
        Product product = new Product();
        product.setOrganizationId("org_1");
        product.setSkuCode("SKU-100");
        product.setName("Test Item");

        Warehouse wh1 = new Warehouse();
        wh1.setOrganizationId("org_1");
        wh1.setCode("WH-A");
        wh1.setName("Warehouse A");

        Warehouse wh2 = new Warehouse();
        wh2.setOrganizationId("org_1");
        wh2.setCode("WH-B");
        wh2.setName("Warehouse B");

        InventoryBalance bal1 = new InventoryBalance();
        bal1.setOrganizationId("org_1");
        bal1.setProduct(product);
        bal1.setWarehouse(wh1);
        bal1.setOnHandQty(30);
        bal1.setAvailableQty(30);

        InventoryBalance bal2 = new InventoryBalance();
        bal2.setOrganizationId("org_1");
        bal2.setProduct(product);
        bal2.setWarehouse(wh2);
        bal2.setOnHandQty(5);
        bal2.setAvailableQty(5);

        when(productRepository.findByIdAndOrganizationId("prd_1", "org_1")).thenReturn(Optional.of(product));
        when(warehouseRepository.findByIdAndOrganizationId("wh_1", "org_1")).thenReturn(Optional.of(wh1));
        when(warehouseRepository.findByIdAndOrganizationId("wh_2", "org_1")).thenReturn(Optional.of(wh2));
        when(balanceRepository.findByOrganizationIdAndProductIdAndWarehouseId(eq("org_1"), any(), any()))
                .thenReturn(Optional.of(bal1), Optional.of(bal2));

        List<InventoryLedger> savedLedgers = new ArrayList<>();
        when(ledgerRepository.save(any())).thenAnswer(inv -> {
            InventoryLedger l = inv.getArgument(0);
            savedLedgers.add(l);
            return l;
        });
        when(balanceRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        LedgerService.TransferResult result = ledgerService.transferStock(new LedgerService.TransferCommand(
                "org_1", "prd_1", "wh_1", "wh_2", 12, "Rebalance", null
        ));

        assertThat(savedLedgers).hasSize(2);
        assertThat(savedLedgers.get(0).getType()).isEqualTo(LedgerEventType.TRANSFER_OUT);
        assertThat(savedLedgers.get(0).getQuantityDelta()).isEqualTo(-12);
        assertThat(savedLedgers.get(1).getType()).isEqualTo(LedgerEventType.TRANSFER_IN);
        assertThat(savedLedgers.get(1).getQuantityDelta()).isEqualTo(12);
        assertThat(savedLedgers.get(0).getReferenceId()).isEqualTo(savedLedgers.get(1).getReferenceId());
        assertThat(result.fromBalance().getOnHandQty()).isEqualTo(18);
        assertThat(result.toBalance().getOnHandQty()).isEqualTo(17);
    }

    @Test
    void transferStock_rejectsIdenticalWarehouses() {
        assertThatThrownBy(() -> ledgerService.transferStock(new LedgerService.TransferCommand(
                "org_1", "prd_1", "wh_1", "wh_1", 5, "", null
        ))).isInstanceOf(ApiException.class).hasMessageContaining("must be different");
    }
}
