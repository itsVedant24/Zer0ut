package io.zer0ut.backend.enterprise;

import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.RealtimeEventPublisher;
import io.zer0ut.backend.inventory.InventoryBalance;
import io.zer0ut.backend.inventory.InventoryBalanceRepository;
import io.zer0ut.backend.inventory.LedgerService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class RebalancingService {

    private final RebalancingRecommendationRepository repo;
    private final InventoryBalanceRepository balanceRepo;
    private final LedgerService ledgerService;
    private final RealtimeEventPublisher eventPublisher;

    public RebalancingService(
            RebalancingRecommendationRepository repo,
            InventoryBalanceRepository balanceRepo,
            LedgerService ledgerService,
            RealtimeEventPublisher eventPublisher
    ) {
        this.repo = repo;
        this.balanceRepo = balanceRepo;
        this.ledgerService = ledgerService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public List<RebalancingRecommendation> evaluateAndGenerate(String orgId) {
        List<InventoryBalance> balances = balanceRepo.findAllForApiV1(orgId, null, null);
        Map<String, List<InventoryBalance>> byProduct = balances.stream()
                .collect(Collectors.groupingBy(b -> b.getProduct().getId()));

        List<RebalancingRecommendation> created = new ArrayList<>();
        for (List<InventoryBalance> rows : byProduct.values()) {
            if (rows.size() < 2) continue;

            List<Map.Entry<InventoryBalance, Integer>> surpluses = new ArrayList<>();
            List<Map.Entry<InventoryBalance, Integer>> shortages = new ArrayList<>();

            for (InventoryBalance b : rows) {
                int rop = b.getProduct().getReorderPointStatic();
                int buffer = Math.max(rop + 5, (int) Math.ceil(rop * 1.5));
                if (b.getAvailableQty() > buffer) {
                    surpluses.add(new AbstractMap.SimpleEntry<>(b, b.getAvailableQty() - buffer));
                } else if (b.getAvailableQty() <= rop) {
                    shortages.add(new AbstractMap.SimpleEntry<>(b, Math.max(1, rop - b.getAvailableQty() + 5)));
                }
            }

            if (surpluses.isEmpty() || shortages.isEmpty()) continue;

            int sIdx = 0;
            for (var targetEntry : shortages) {
                int need = targetEntry.getValue();
                InventoryBalance target = targetEntry.getKey();
                while (need > 0 && sIdx < surpluses.size()) {
                    var srcEntry = surpluses.get(sIdx);
                    int avail = srcEntry.getValue();
                    if (avail <= 0) {
                        sIdx++;
                        continue;
                    }
                    int move = Math.min(need, avail);
                    InventoryBalance src = srcEntry.getKey();

                    RebalancingRecommendation rec = new RebalancingRecommendation();
                    rec.setOrganizationId(orgId);
                    rec.setProduct(src.getProduct());
                    rec.setSourceWarehouse(src.getWarehouse());
                    rec.setTargetWarehouse(target.getWarehouse());
                    rec.setRecommendedQty(move);
                    rec.setEstimatedTransferCost(BigDecimal.valueOf(move * 1.5));
                    rec.setTransitDays(2);
                    rec.setReason(src.getWarehouse().getCode() + " holds " + avail + " surplus units; "
                            + target.getWarehouse().getCode() + " is at " + target.getAvailableQty()
                            + " <= ROP " + target.getProduct().getReorderPointStatic());
                    created.add(repo.save(rec));

                    srcEntry.setValue(avail - move);
                    need -= move;
                }
            }
        }
        return created;
    }

    @Transactional
    public RebalancingRecommendation executeTransfer(String orgId, String id, String actorUserId) {
        RebalancingRecommendation rec = repo.findByIdAndOrgWithDetails(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Rebalancing recommendation not found"));
        if (rec.getStatus() != RebalancingRecommendation.Status.PENDING) {
            throw ApiException.conflict("Recommendation is already finalized");
        }

        ledgerService.transferStock(new LedgerService.TransferCommand(
                orgId,
                rec.getProduct().getId(),
                rec.getSourceWarehouse().getId(),
                rec.getTargetWarehouse().getId(),
                rec.getRecommendedQty(),
                "Rebalance transfer (" + rec.getId() + ")",
                actorUserId
        ));

        rec.setStatus(RebalancingRecommendation.Status.EXECUTED);
        rec.setExecutedAt(Instant.now());
        rec = repo.save(rec);

        eventPublisher.publish(orgId, "REBALANCE_EXECUTED", "Rebalance executed",
                rec.getRecommendedQty() + " units of " + rec.getProduct().getSkuCode()
                        + " moved from " + rec.getSourceWarehouse().getCode() + " to " + rec.getTargetWarehouse().getCode());
        return rec;
    }
}
