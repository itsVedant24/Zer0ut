package io.zer0ut.backend.enterprise;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.inventory.InventoryBalance;
import io.zer0ut.backend.inventory.InventoryBalanceRepository;
import io.zer0ut.backend.inventory.InventoryLedger;
import io.zer0ut.backend.inventory.InventoryLedgerRepository;
import io.zer0ut.backend.inventory.LedgerEventType;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class SimulationService {

    private final SimulationRunRepository runRepo;
    private final InventoryBalanceRepository balanceRepo;
    private final InventoryLedgerRepository ledgerRepo;
    private final ObjectMapper objectMapper;

    public SimulationService(
            SimulationRunRepository runRepo,
            InventoryBalanceRepository balanceRepo,
            InventoryLedgerRepository ledgerRepo,
            ObjectMapper objectMapper
    ) {
        this.runRepo = runRepo;
        this.balanceRepo = balanceRepo;
        this.ledgerRepo = ledgerRepo;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public SimulationRun runWhatIf(
            String orgId,
            String userId,
            String name,
            int leadTimeDeltaDays,
            BigDecimal demandMultiplier,
            BigDecimal serviceLevelOverride
    ) {
        List<InventoryBalance> balances = balanceRepo.findAllForApiV1(orgId, null, null);
        List<InventoryLedger> sales = ledgerRepo.searchLedger(
                orgId, null, null, LedgerEventType.SALE, null, null, PageRequest.of(0, 500)
        ).getContent();

        Map<String, Double> dailyDemandByKey = sales.stream()
                .collect(Collectors.groupingBy(
                        l -> l.getProduct().getId() + ":" + l.getWarehouse().getId(),
                        Collectors.summingDouble(l -> Math.abs(l.getQuantityDelta()) / 14.0)
                ));

        List<Map<String, Object>> affectedItems = new ArrayList<>();
        BigDecimal stockoutValue = BigDecimal.ZERO;
        BigDecimal workingCapitalDelta = BigDecimal.ZERO;
        double mult = demandMultiplier != null ? demandMultiplier.doubleValue() : 1.0;

        for (InventoryBalance b : balances) {
            Product p = b.getProduct();
            String key = p.getId() + ":" + b.getWarehouse().getId();
            double baseDaily = dailyDemandByKey.getOrDefault(key, 0.0);
            double simDaily = Math.max(0.0, baseDaily * mult);
            int baseLt = p.getSupplier() != null ? p.getSupplier().getLeadTimeDays() : 7;
            int simLt = Math.max(1, baseLt + leadTimeDeltaDays);
            double demandDuringLt = simDaily * simLt;

            if (b.getAvailableQty() < demandDuringLt) {
                int shortfall = (int) Math.ceil(demandDuringLt - b.getAvailableQty());
                stockoutValue = stockoutValue.add(p.getSellingPrice().multiply(BigDecimal.valueOf(shortfall)));
                workingCapitalDelta = workingCapitalDelta.add(p.getUnitCost().multiply(BigDecimal.valueOf(shortfall)));
                affectedItems.add(Map.of(
                        "skuCode", p.getSkuCode(),
                        "productName", p.getName(),
                        "warehouseCode", b.getWarehouse().getCode(),
                        "availableQty", b.getAvailableQty(),
                        "shortfallQty", shortfall,
                        "simulatedLeadTimeDays", simLt
                ));
            }
        }

        SimulationRun run = new SimulationRun();
        run.setOrganizationId(orgId);
        run.setName(name != null && !name.isBlank() ? name.trim() : "What-If Scenario");
        run.setLeadTimeDeltaDays(leadTimeDeltaDays);
        run.setDemandMultiplier(demandMultiplier != null ? demandMultiplier : BigDecimal.ONE);
        run.setServiceLevelOverride(serviceLevelOverride);
        run.setAffectedSkusCount(affectedItems.size());
        run.setProjectedStockoutValue(stockoutValue.setScale(2, RoundingMode.HALF_UP));
        run.setWorkingCapitalDelta(workingCapitalDelta.setScale(2, RoundingMode.HALF_UP));
        try {
            run.setResultJson(objectMapper.writeValueAsString(affectedItems));
        } catch (Exception e) {
            run.setResultJson("[]");
        }
        run.setCreatedBy(userId);
        return runRepo.save(run);
    }
}
