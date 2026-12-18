package io.zer0ut.backend;

import io.zer0ut.backend.po.PurchaseOrderService;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PurchaseOrderServiceTest {

    @Test
    void applyMoqAndCasePack_enforcesMoqAndRoundsUpToCasePack() {
        PurchaseOrderService.RoundedOrderQty res =
                PurchaseOrderService.applyMoqAndCasePack(8, 25, 12);

        // 8 -> raised to MOQ 25 -> rounded up to multiple of 12 => 36
        assertThat(res.orderedQty()).isEqualTo(36);
        assertThat(res.moqApplied()).isEqualTo(25);
        assertThat(res.casePackApplied()).isEqualTo(12);
        assertThat(res.reason()).contains("MOQ 25").contains("case-pack of 12");
    }

    @Test
    void applyMoqAndCasePack_returnsExactWhenAlreadyCompliant() {
        PurchaseOrderService.RoundedOrderQty res =
                PurchaseOrderService.applyMoqAndCasePack(24, 10, 6);

        assertThat(res.orderedQty()).isEqualTo(24);
        assertThat(res.reason()).isEqualTo("Exact net requirement");
    }
}
