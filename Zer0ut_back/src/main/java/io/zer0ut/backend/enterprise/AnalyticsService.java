package io.zer0ut.backend.enterprise;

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
public class AnalyticsService {

    private final InventoryBalanceRepository balanceRepo;
    private final InventoryLedgerRepository ledgerRepo;

    public AnalyticsService(InventoryBalanceRepository balanceRepo, InventoryLedgerRepository ledgerRepo) {
        this.balanceRepo = balanceRepo;
        this.ledgerRepo = ledgerRepo;
    }

    public record SkuClassificationDto(
            String skuCode,
            String productName,
            String category,
            int onHandQty,
            BigDecimal inventoryValue,
            BigDecimal revenue90d,
            String abcClass,
            String xyzClass,
            double gmroi
    ) {}

    public record AnalyticsSummaryDto(
            double gmroi,
            double inventoryTurnover,
            double dioDays,
            BigDecimal annualCarryingCost,
            Map<String, Integer> abcXyzMatrix,
            List<SkuClassificationDto> items
    ) {}

    @Transactional(readOnly = true)
    public AnalyticsSummaryDto computeOrganizationAnalytics(String orgId) {
        List<InventoryBalance> balances = balanceRepo.findAllForApiV1(orgId, null, null);
        List<InventoryLedger> sales = ledgerRepo.searchLedger(
                orgId, null, null, LedgerEventType.SALE, null, null, PageRequest.of(0, 1000)
        ).getContent();

        Map<String, Integer> unitsSoldByProd = sales.stream()
                .collect(Collectors.groupingBy(
                        l -> l.getProduct().getId(),
                        Collectors.summingInt(l -> Math.abs(l.getQuantityDelta()))
                ));

        Map<String, Product> productMap = new LinkedHashMap<>();
        Map<String, Integer> onHandByProd = new HashMap<>();
        Map<String, BigDecimal> invValueByProd = new HashMap<>();

        for (InventoryBalance b : balances) {
            Product p = b.getProduct();
            productMap.putIfAbsent(p.getId(), p);
            onHandByProd.merge(p.getId(), b.getOnHandQty(), Integer::sum);
            invValueByProd.merge(
                    p.getId(),
                    p.getUnitCost().multiply(BigDecimal.valueOf(b.getOnHandQty())),
                    BigDecimal::add
            );
        }

        BigDecimal totalInvValue = invValueByProd.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalCogs90d = BigDecimal.ZERO;
        BigDecimal totalGrossMargin90d = BigDecimal.ZERO;
        BigDecimal totalRevenue90d = BigDecimal.ZERO;

        Map<String, BigDecimal> revByProd = new HashMap<>();
        for (Map.Entry<String, Product> e : productMap.entrySet()) {
            String pid = e.getKey();
            Product p = e.getValue();
            int sold = unitsSoldByProd.getOrDefault(pid, 0);
            BigDecimal rev = p.getSellingPrice().multiply(BigDecimal.valueOf(sold));
            BigDecimal cogs = p.getUnitCost().multiply(BigDecimal.valueOf(sold));
            revByProd.put(pid, rev);
            totalRevenue90d = totalRevenue90d.add(rev);
            totalCogs90d = totalCogs90d.add(cogs);
            totalGrossMargin90d = totalGrossMargin90d.add(rev.subtract(cogs));
        }

        double annualizedCogs = totalCogs90d.doubleValue() * 4.0;
        double annualizedMargin = totalGrossMargin90d.doubleValue() * 4.0;
        double invVal = totalInvValue.doubleValue();

        double gmroi = invVal > 0 ? round2(annualizedMargin / invVal) : 0.0;
        double turnover = invVal > 0 ? round2(annualizedCogs / invVal) : 0.0;
        double dioDays = turnover > 0 ? round2(365.0 / turnover) : 0.0;
        // Standard 20% annual carrying cost (storage, capital, insurance, obsolescence)
        BigDecimal carryingCost = totalInvValue.multiply(new BigDecimal("0.20")).setScale(2, RoundingMode.HALF_UP);

        // Sort by revenue for ABC Pareto
        List<Map.Entry<String, BigDecimal>> sorted = revByProd.entrySet().stream()
                .sorted((a, b) -> b.getValue().compareTo(a.getValue()))
                .toList();

        double totalRev = totalRevenue90d.doubleValue();
        double cum = 0.0;
        Map<String, Integer> matrix = new LinkedHashMap<>();
        for (String a : List.of("A", "B", "C")) {
            for (String x : List.of("X", "Y", "Z")) {
                matrix.put(a + x, 0);
            }
        }

        List<SkuClassificationDto> itemDtos = new ArrayList<>();
        for (var entry : sorted) {
            String pid = entry.getKey();
            Product p = productMap.get(pid);
            double rev = entry.getValue().doubleValue();
            String abc = totalRev <= 0 ? "C" : (cum / totalRev < 0.80 ? "A" : (cum / totalRev < 0.95 ? "B" : "C"));
            cum += rev;

            int sold = unitsSoldByProd.getOrDefault(pid, 0);
            String xyz = sold >= 20 ? "X" : (sold >= 5 ? "Y" : "Z");
            matrix.merge(abc + xyz, 1, Integer::sum);

            BigDecimal pInvVal = invValueByProd.getOrDefault(pid, BigDecimal.ZERO);
            BigDecimal pMargin = p.getSellingPrice().subtract(p.getUnitCost()).multiply(BigDecimal.valueOf(sold * 4L));
            double skuGmroi = pInvVal.doubleValue() > 0 ? round2(pMargin.doubleValue() / pInvVal.doubleValue()) : 0.0;

            itemDtos.add(new SkuClassificationDto(
                    p.getSkuCode(),
                    p.getName(),
                    p.getCategory(),
                    onHandByProd.getOrDefault(pid, 0),
                    pInvVal.setScale(2, RoundingMode.HALF_UP),
                    entry.getValue().setScale(2, RoundingMode.HALF_UP),
                    abc,
                    xyz,
                    skuGmroi
            ));
        }

        return new AnalyticsSummaryDto(gmroi, turnover, dioDays, carryingCost, matrix, itemDtos);
    }

    private static double round2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
