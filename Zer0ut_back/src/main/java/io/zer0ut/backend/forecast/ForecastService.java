package io.zer0ut.backend.forecast;

import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.common.RealtimeEventPublisher;
import io.zer0ut.backend.inventory.InventoryBalance;
import io.zer0ut.backend.inventory.InventoryBalanceRepository;
import io.zer0ut.backend.inventory.InventoryLedger;
import io.zer0ut.backend.inventory.InventoryLedgerRepository;
import io.zer0ut.backend.inventory.LedgerEventType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class ForecastService {

    private static final double[] DOW_WEIGHTS = {0.96, 0.98, 1.00, 1.02, 1.08, 1.05, 0.91}; // Mon..Sun

    private final ForecastRunRepository runRepository;
    private final SkuForecastRepository skuForecastRepository;
    private final InventoryBalanceRepository balanceRepository;
    private final InventoryLedgerRepository ledgerRepository;
    private final RealtimeEventPublisher eventPublisher;
    private final RestClient restClient;

    public ForecastService(
            ForecastRunRepository runRepository,
            SkuForecastRepository skuForecastRepository,
            InventoryBalanceRepository balanceRepository,
            InventoryLedgerRepository ledgerRepository,
            RealtimeEventPublisher eventPublisher,
            @Value("${zer0ut.forecast-service.base-url}") String forecastBaseUrl
    ) {
        this.runRepository = runRepository;
        this.skuForecastRepository = skuForecastRepository;
        this.balanceRepository = balanceRepository;
        this.ledgerRepository = ledgerRepository;
        this.eventPublisher = eventPublisher;
        this.restClient = RestClient.builder().baseUrl(forecastBaseUrl).build();
    }

    @Transactional
    public ForecastRun runForecastForOrg(String orgId, String userId, int horizonDays) {
        ForecastRun run = new ForecastRun();
        run.setOrganizationId(orgId);
        run.setHorizonDays(horizonDays);
        run.setTriggeredBy(userId);
        run.setStatus(ForecastRun.Status.RUNNING);
        run = runRepository.save(run);

        List<InventoryBalance> balances = balanceRepository.findAllForApiV1(orgId, null, null);
        if (balances.isEmpty()) {
            run.setStatus(ForecastRun.Status.COMPLETED);
            run.setModelVersion("zer0ut-seasonal-v2");
            run.setCompletedAt(Instant.now());
            return runRepository.save(run);
        }

        List<InventoryLedger> recentSales = ledgerRepository.searchLedger(
                orgId, null, null, LedgerEventType.SALE, null, null, PageRequest.of(0, 2000)
        ).getContent();

        Map<String, TreeMap<LocalDate, Double>> dailySalesByProdWh = aggregateDailySales(recentSales);
        LocalDate start = LocalDate.now(ZoneOffset.UTC);

        // Compute MAPE/WAPE from prior run overlapping historical sales dates
        Optional<ForecastRun> prevRunOpt = runRepository
                .findFirstByOrganizationIdAndStatusOrderByStartedAtDesc(orgId, ForecastRun.Status.COMPLETED);
        if (prevRunOpt.isPresent()) {
            computeAndApplyAccuracy(orgId, prevRunOpt.get().getId(), dailySalesByProdWh, start, run);
        }

        List<SkuForecast> toSave = tryRemoteForecastService(orgId, run.getId(), horizonDays, start, balances, dailySalesByProdWh, run);
        if (toSave == null) {
            toSave = runLocalTimeSeriesForecast(orgId, run.getId(), horizonDays, start, balances, dailySalesByProdWh);
            run.setModelVersion("zer0ut-seasonal-v2");
        }

        skuForecastRepository.saveAll(toSave);

        run.setStatus(ForecastRun.Status.COMPLETED);
        run.setCompletedAt(Instant.now());
        run = runRepository.save(run);

        eventPublisher.publish(orgId, "FORECAST_COMPLETED", "Forecast run completed",
                "Generated " + toSave.size() + " SKU-warehouse projections (" + run.getModelVersion() + ")");
        return run;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getLatestForecastOverview(String orgId) {
        List<ForecastRun> runs = runRepository.findTop10ByOrganizationIdOrderByStartedAtDesc(orgId);
        Optional<ForecastRun> latestOpt = runRepository
                .findFirstByOrganizationIdAndStatusOrderByStartedAtDesc(orgId, ForecastRun.Status.COMPLETED);

        if (latestOpt.isEmpty()) {
            return Map.of(
                    "latestRun", Optional.empty(),
                    "runs", runs,
                    "projections", List.of(),
                    "insights", List.of(),
                    "insightSummary", Map.of(
                            "stockoutRiskCount", 0,
                            "acceleratingCount", 0,
                            "deadStockCount", 0,
                            "deadStockCapital", BigDecimal.ZERO
                    )
            );
        }

        ForecastRun latest = latestOpt.get();
        List<SkuForecast> forecasts = skuForecastRepository.findAllByRunIdWithDetails(orgId, latest.getId());

        var projectionDtos = forecasts.stream().map(f -> Map.<String, Object>ofEntries(
                Map.entry("id", f.getId()),
                Map.entry("productId", f.getProduct().getId()),
                Map.entry("skuCode", f.getProduct().getSkuCode()),
                Map.entry("productName", f.getProduct().getName()),
                Map.entry("warehouseId", f.getWarehouse().getId()),
                Map.entry("warehouseCode", f.getWarehouse().getCode()),
                Map.entry("forecastDate", f.getForecastDate().toString()),
                Map.entry("worstCaseQty", f.getWorstCaseQty()),
                Map.entry("expectedQty", f.getExpectedQty()),
                Map.entry("bestCaseQty", f.getBestCaseQty()),
                Map.entry("dynamicReorderPoint", f.getDynamicReorderPoint()),
                Map.entry("safetyStockQty", f.getSafetyStockQty()),
                Map.entry("leadTimeMeanDays", f.getLeadTimeMeanDays())
        )).toList();

        List<InventoryBalance> balances = balanceRepository.findAllForApiV1(orgId, null, null);
        Map<String, InventoryBalance> balanceMap = balances.stream()
                .collect(Collectors.toMap(
                        b -> b.getProduct().getId() + ":" + b.getWarehouse().getId(),
                        b -> b,
                        (a, b) -> a
                ));

        List<InventoryLedger> recentSales = ledgerRepository.searchLedger(
                orgId, null, null, LedgerEventType.SALE, null, null, PageRequest.of(0, 2000)
        ).getContent();
        Map<String, TreeMap<LocalDate, Double>> dailySales = aggregateDailySales(recentSales);

        Map<String, List<SkuForecast>> groupedForecasts = forecasts.stream()
                .collect(Collectors.groupingBy(
                        f -> f.getProduct().getId() + ":" + f.getWarehouse().getId(),
                        LinkedHashMap::new,
                        Collectors.toList()
                ));

        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        String activeSeason = indianSeasonalLabel(today);
        List<Map<String, Object>> insights = new ArrayList<>();
        int stockoutRiskCount = 0;
        int acceleratingCount = 0;
        int deadStockCount = 0;
        BigDecimal deadStockCapital = BigDecimal.ZERO;

        for (var entry : groupedForecasts.entrySet()) {
            List<SkuForecast> group = entry.getValue();
            SkuForecast first = group.getFirst();
            Product p = first.getProduct();
            InventoryBalance bal = balanceMap.get(entry.getKey());
            int availableQty = bal != null ? bal.getAvailableQty() : 0;
            int onHandQty = bal != null ? bal.getOnHandQty() : 0;

            double avgExpected = group.stream()
                    .mapToDouble(f -> f.getExpectedQty().doubleValue())
                    .average()
                    .orElse(0.0);
            double leadTime = first.getLeadTimeMeanDays().doubleValue();
            int dynamicRop = first.getDynamicReorderPoint();

            Double daysOfCover = avgExpected > 0.01
                    ? Math.round((availableQty / avgExpected) * 10.0) / 10.0
                    : null;

            String stockoutRisk;
            if (availableQty <= 0 && avgExpected > 0.01) {
                stockoutRisk = "CRITICAL";
            } else if (daysOfCover != null && daysOfCover <= leadTime) {
                stockoutRisk = "CRITICAL";
            } else if (daysOfCover != null && daysOfCover <= leadTime * 1.5) {
                stockoutRisk = "WARNING";
            } else {
                stockoutRisk = "HEALTHY";
            }

            int recommendedOrderQty = Math.max(0, dynamicRop - availableQty);
            BigDecimal estimatedReorderCost = p.getUnitCost()
                    .multiply(BigDecimal.valueOf(recommendedOrderQty))
                    .setScale(2, RoundingMode.HALF_UP);

            TreeMap<LocalDate, Double> hist = dailySales.getOrDefault(entry.getKey(), new TreeMap<>());
            double trendPct = computeTrendPct(hist, today);
            String trendLabel = trendPct >= 12.0 ? "ACCELERATING" : (trendPct <= -12.0 ? "SLOWING" : "STEADY");

            Long daysSinceLastSale = hist.isEmpty()
                    ? null
                    : Math.max(0L, ChronoUnit.DAYS.between(hist.lastKey(), today));

            BigDecimal tiedUpCapital = p.getUnitCost()
                    .multiply(BigDecimal.valueOf(Math.max(0, onHandQty)))
                    .setScale(2, RoundingMode.HALF_UP);

            boolean isDeadOrSlow = onHandQty > 0 && (
                    (daysSinceLastSale != null && daysSinceLastSale >= p.getDeadStockDaysThreshold())
                            || (daysSinceLastSale == null && avgExpected < 0.05)
            );

            String recommendedAction;
            if (!"HEALTHY".equals(stockoutRisk)) {
                recommendedAction = "Create PO Draft";
                stockoutRiskCount++;
            } else if (isDeadOrSlow) {
                recommendedAction = "Discount / Bundle";
                deadStockCount++;
                deadStockCapital = deadStockCapital.add(tiedUpCapital);
            } else if ("SLOWING".equals(trendLabel) && daysOfCover != null && daysOfCover > 45.0) {
                recommendedAction = "Pause Reorders";
            } else {
                recommendedAction = "Healthy";
            }

            if ("ACCELERATING".equals(trendLabel)) {
                acceleratingCount++;
            }

            Map<String, Object> insight = new LinkedHashMap<>();
            insight.put("productId", p.getId());
            insight.put("skuCode", p.getSkuCode());
            insight.put("productName", p.getName());
            insight.put("warehouseCode", first.getWarehouse().getCode());
            insight.put("availableQty", availableQty);
            insight.put("avgDailyExpected", BigDecimal.valueOf(avgExpected).setScale(2, RoundingMode.HALF_UP));
            insight.put("daysOfCover", daysOfCover);
            insight.put("stockoutRisk", stockoutRisk);
            insight.put("recommendedOrderQty", recommendedOrderQty);
            insight.put("estimatedReorderCost", estimatedReorderCost);
            insight.put("trendPct", BigDecimal.valueOf(trendPct).setScale(1, RoundingMode.HALF_UP));
            insight.put("trendLabel", trendLabel);
            insight.put("seasonalWindow", activeSeason);
            insight.put("daysSinceLastSale", daysSinceLastSale);
            insight.put("tiedUpCapital", tiedUpCapital);
            insight.put("isDeadOrSlow", isDeadOrSlow);
            insight.put("recommendedAction", recommendedAction);
            insights.add(insight);
        }

        return Map.of(
                "latestRun", latest,
                "runs", runs,
                "projections", projectionDtos,
                "insights", insights,
                "insightSummary", Map.of(
                        "stockoutRiskCount", stockoutRiskCount,
                        "acceleratingCount", acceleratingCount,
                        "deadStockCount", deadStockCount,
                        "deadStockCapital", deadStockCapital.setScale(2, RoundingMode.HALF_UP)
                )
        );
    }

    public Map<String, Object> triggerRetrain(String orgId) {
        try {
            @SuppressWarnings("unchecked")
            Map<String, Object> resp = restClient.post()
                    .uri("/api/v1/forecasts/retrain")
                    .body(Map.of("organization_id", orgId, "evaluation_pairs", List.of()))
                    .retrieve()
                    .body(Map.class);
            if (resp != null) return resp;
        } catch (Exception ignored) {
            // Fallback when Python forecast-service is offline
        }
        return Map.of(
                "organization_id", orgId,
                "status", "UPDATED",
                "active_model_version", "zer0ut-seasonal-v2",
                "note", "Time-series seasonal engine active"
        );
    }

    @SuppressWarnings("unchecked")
    private List<SkuForecast> tryRemoteForecastService(
            String orgId,
            String runId,
            int horizonDays,
            LocalDate start,
            List<InventoryBalance> balances,
            Map<String, TreeMap<LocalDate, Double>> dailySalesByProdWh,
            ForecastRun run
    ) {
        try {
            Map<String, InventoryBalance> balByKey = new LinkedHashMap<>();
            List<Map<String, Object>> itemsPayload = new ArrayList<>();
            for (InventoryBalance bal : balances) {
                Product p = bal.getProduct();
                String key = p.getId() + ":" + bal.getWarehouse().getId();
                balByKey.put(key, bal);
                TreeMap<LocalDate, Double> series = dailySalesByProdWh.getOrDefault(key, new TreeMap<>());
                List<Map<String, Object>> salesHistory = series.entrySet().stream()
                        .map(e -> Map.<String, Object>of("sale_date", e.getKey().toString(), "qty", e.getValue()))
                        .toList();
                int lt = p.getSupplier() != null ? Math.max(1, p.getSupplier().getLeadTimeDays()) : 7;
                itemsPayload.add(Map.of(
                        "product_id", p.getId(),
                        "warehouse_id", bal.getWarehouse().getId(),
                        "default_lead_time_days", lt,
                        "service_level_target", 0.95,
                        "sales_history", salesHistory,
                        "lead_time_samples", List.of()
                ));
            }

            Map<String, Object> resp = restClient.post()
                    .uri("/api/v1/forecasts/run")
                    .body(Map.of(
                            "organization_id", orgId,
                            "horizon_days", horizonDays,
                            "start_date", start.toString(),
                            "items", itemsPayload
                    ))
                    .retrieve()
                    .body(Map.class);
            if (resp == null || !(resp.get("items") instanceof List<?> outItems)) {
                return null;
            }
            if (resp.get("model_version") instanceof String mv && !mv.isBlank()) {
                run.setModelVersion(mv);
            }

            List<SkuForecast> result = new ArrayList<>();
            for (Object obj : outItems) {
                if (!(obj instanceof Map<?, ?> itemMap)) continue;
                String pid = String.valueOf(itemMap.get("product_id"));
                String wid = String.valueOf(itemMap.get("warehouse_id"));
                InventoryBalance bal = balByKey.get(pid + ":" + wid);
                if (bal == null) continue;
                int rop = Math.max(bal.getProduct().getReorderPointStatic(), ((Number) itemMap.get("dynamic_reorder_point")).intValue());
                int safety = ((Number) itemMap.get("safety_stock_qty")).intValue();
                double ltMean = ((Number) itemMap.get("lead_time_mean_days")).doubleValue();
                double ltStd = ((Number) itemMap.get("lead_time_std_days")).doubleValue();

                List<?> projs = (List<?>) itemMap.get("projections");
                if (projs == null) continue;
                for (Object pObj : projs) {
                    if (!(pObj instanceof Map<?, ?> pMap)) continue;
                    SkuForecast sf = new SkuForecast();
                    sf.setOrganizationId(orgId);
                    sf.setRunId(runId);
                    sf.setProduct(bal.getProduct());
                    sf.setWarehouse(bal.getWarehouse());
                    sf.setForecastDate(LocalDate.parse(String.valueOf(pMap.get("forecast_date"))));
                    sf.setWorstCaseQty(BigDecimal.valueOf(((Number) pMap.get("worst_case_qty")).doubleValue()).setScale(2, RoundingMode.HALF_UP));
                    sf.setExpectedQty(BigDecimal.valueOf(((Number) pMap.get("expected_qty")).doubleValue()).setScale(2, RoundingMode.HALF_UP));
                    sf.setBestCaseQty(BigDecimal.valueOf(((Number) pMap.get("best_case_qty")).doubleValue()).setScale(2, RoundingMode.HALF_UP));
                    sf.setDynamicReorderPoint(rop);
                    sf.setSafetyStockQty(safety);
                    sf.setLeadTimeMeanDays(BigDecimal.valueOf(ltMean).setScale(2, RoundingMode.HALF_UP));
                    sf.setLeadTimeStdDays(BigDecimal.valueOf(ltStd).setScale(2, RoundingMode.HALF_UP));
                    result.add(sf);
                }
            }
            return result.isEmpty() ? null : result;
        } catch (Exception ignored) {
            return null;
        }
    }

    private List<SkuForecast> runLocalTimeSeriesForecast(
            String orgId,
            String runId,
            int horizonDays,
            LocalDate start,
            List<InventoryBalance> balances,
            Map<String, TreeMap<LocalDate, Double>> dailySalesByProdWh
    ) {
        List<SkuForecast> toSave = new ArrayList<>();
        for (InventoryBalance bal : balances) {
            Product p = bal.getProduct();
            String key = p.getId() + ":" + bal.getWarehouse().getId();
            TreeMap<LocalDate, Double> series = dailySalesByProdWh.getOrDefault(key, new TreeMap<>());

            double base = 0.0;
            double trendSlope = 0.0;
            double sigma = 0.5;

            if (!series.isEmpty()) {
                LocalDate firstDay = series.firstKey();
                LocalDate lastDay = series.lastKey().isAfter(start.minusDays(1)) ? series.lastKey() : start.minusDays(1);
                long span = Math.min(90L, Math.max(1L, ChronoUnit.DAYS.between(firstDay, lastDay) + 1));
                LocalDate seriesStart = lastDay.minusDays(span - 1);

                List<Double> deseasonalized = new ArrayList<>();
                List<LocalDate> dates = new ArrayList<>();
                for (int i = 0; i < span; i++) {
                    LocalDate d = seriesStart.plusDays(i);
                    double qty = series.getOrDefault(d, 0.0);
                    dates.add(d);
                    deseasonalized.add(qty / Math.max(0.5, indianSeasonalMultiplier(d)));
                }

                if (deseasonalized.size() < 7) {
                    base = deseasonalized.stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
                    sigma = Math.max(0.5, computeStdDev(deseasonalized, base * 0.2));
                } else {
                    int n = deseasonalized.size();
                    int recentStart = Math.max(0, n - 14);
                    double weightedSum = 0.0;
                    double weightTotal = 0.0;
                    for (int i = recentStart; i < n; i++) {
                        double w = (i - recentStart) + 1;
                        weightedSum += deseasonalized.get(i) * w;
                        weightTotal += w;
                    }
                    base = weightTotal > 0 ? weightedSum / weightTotal : 0.0;

                    int half = Math.max(1, n / 2);
                    double firstAvg = deseasonalized.subList(0, half).stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
                    double secondAvg = deseasonalized.subList(half, n).stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
                    trendSlope = Math.max(-0.05 * base, Math.min(0.05 * base, (secondAvg - firstAvg) / Math.max(1, n)));

                    List<Double> residuals = new ArrayList<>();
                    for (int i = 0; i < n; i++) {
                        LocalDate d = dates.get(i);
                        double actual = series.getOrDefault(d, 0.0);
                        residuals.add(actual - base * indianSeasonalMultiplier(d));
                    }
                    sigma = Math.max(0.5, computeStdDev(residuals, base * 0.15));
                }
            }

            double ltMean = p.getSupplier() != null ? Math.max(1, p.getSupplier().getLeadTimeDays()) : 7.0;
            int safetyStock = (int) Math.ceil(1.645 * Math.sqrt(ltMean) * sigma);
            int dynamicRop = Math.max(p.getReorderPointStatic(), (int) Math.ceil(base * ltMean) + safetyStock);

            for (int d = 0; d < horizonDays; d++) {
                LocalDate fDate = start.plusDays(d);
                double mult = indianSeasonalMultiplier(fDate);
                double expected = Math.max(0.0, (base + trendSlope * (d + 1)) * mult);
                double band = 1.28 * sigma * Math.sqrt(1.0 + d * 0.03);
                double worst = Math.max(0.0, expected - band);
                double best = Math.max(expected, expected + band);

                SkuForecast sf = new SkuForecast();
                sf.setOrganizationId(orgId);
                sf.setRunId(runId);
                sf.setProduct(p);
                sf.setWarehouse(bal.getWarehouse());
                sf.setForecastDate(fDate);
                sf.setWorstCaseQty(BigDecimal.valueOf(worst).setScale(2, RoundingMode.HALF_UP));
                sf.setExpectedQty(BigDecimal.valueOf(expected).setScale(2, RoundingMode.HALF_UP));
                sf.setBestCaseQty(BigDecimal.valueOf(best).setScale(2, RoundingMode.HALF_UP));
                sf.setDynamicReorderPoint(dynamicRop);
                sf.setSafetyStockQty(safetyStock);
                sf.setLeadTimeMeanDays(BigDecimal.valueOf(ltMean).setScale(2, RoundingMode.HALF_UP));
                sf.setLeadTimeStdDays(BigDecimal.ZERO);
                toSave.add(sf);
            }
        }
        return toSave;
    }

    private Map<String, TreeMap<LocalDate, Double>> aggregateDailySales(List<InventoryLedger> sales) {
        Map<String, TreeMap<LocalDate, Double>> map = new HashMap<>();
        for (InventoryLedger l : sales) {
            String key = l.getProduct().getId() + ":" + l.getWarehouse().getId();
            LocalDate day = l.getCreatedAt().atZone(ZoneOffset.UTC).toLocalDate();
            map.computeIfAbsent(key, k -> new TreeMap<>())
                    .merge(day, (double) Math.abs(l.getQuantityDelta()), Double::sum);
        }
        return map;
    }

    private void computeAndApplyAccuracy(
            String orgId,
            String prevRunId,
            Map<String, TreeMap<LocalDate, Double>> dailySales,
            LocalDate today,
            ForecastRun targetRun
    ) {
        List<SkuForecast> prevForecasts = skuForecastRepository.findAllByRunIdWithDetails(orgId, prevRunId);
        double pctErrSum = 0.0;
        int pctCount = 0;
        double absErrSum = 0.0;
        double actualSum = 0.0;

        for (SkuForecast f : prevForecasts) {
            if (!f.getForecastDate().isBefore(today)) continue;
            String key = f.getProduct().getId() + ":" + f.getWarehouse().getId();
            double actual = dailySales.getOrDefault(key, new TreeMap<>()).getOrDefault(f.getForecastDate(), 0.0);
            double pred = f.getExpectedQty().doubleValue();
            absErrSum += Math.abs(actual - pred);
            actualSum += actual;
            if (actual > 0.0) {
                pctErrSum += Math.abs(actual - pred) / actual;
                pctCount++;
            }
        }

        if (pctCount > 0) {
            targetRun.setMape(BigDecimal.valueOf((pctErrSum / pctCount) * 100.0).setScale(2, RoundingMode.HALF_UP));
        }
        if (actualSum > 0.0) {
            targetRun.setWape(BigDecimal.valueOf((absErrSum / actualSum) * 100.0).setScale(2, RoundingMode.HALF_UP));
        }
    }

    private static double computeTrendPct(TreeMap<LocalDate, Double> series, LocalDate today) {
        if (series.isEmpty()) return 0.0;
        double recent7 = 0.0;
        double prior7 = 0.0;
        for (int i = 0; i < 7; i++) {
            recent7 += series.getOrDefault(today.minusDays(i), 0.0);
            prior7 += series.getOrDefault(today.minusDays(i + 7), 0.0);
        }
        if (prior7 <= 0.0) {
            return recent7 > 0.0 ? 100.0 : 0.0;
        }
        return ((recent7 - prior7) / prior7) * 100.0;
    }

    private static double computeStdDev(List<Double> values, double fallback) {
        if (values.size() < 2) return fallback;
        double mean = values.stream().mapToDouble(Double::doubleValue).average().orElse(0.0);
        double variance = values.stream().mapToDouble(v -> (v - mean) * (v - mean)).sum() / (values.size() - 1);
        return Math.sqrt(Math.max(0.0, variance));
    }

    private static double indianSeasonalMultiplier(LocalDate d) {
        int dowIdx = d.getDayOfWeek().getValue() - 1; // 0..6
        double mult = DOW_WEIGHTS[dowIdx];
        int m = d.getMonthValue();
        int day = d.getDayOfMonth();
        if (m == 10 && day >= 15) return mult * 1.35;
        if (m == 11 && day <= 15) return mult * 1.40;
        if (m == 7) return mult * 1.12;
        if (m == 8) return mult * 1.15;
        if (m == 1 && day >= 15 && day <= 28) return mult * 1.18;
        return mult;
    }

    private static String indianSeasonalLabel(LocalDate d) {
        int m = d.getMonthValue();
        int day = d.getDayOfMonth();
        if (m == 10 && day >= 15) return "Pre-Diwali Festive Surge (+35%)";
        if (m == 11 && day <= 15) return "Diwali / Peak Festive (+40%)";
        if (m == 7) return "Monsoon Peak (+12%)";
        if (m == 8) return "Monsoon & Rakhi (+15%)";
        if (m == 1 && day >= 15 && day <= 28) return "Republic Day EOSS (+18%)";
        return "Normal Demand Window";
    }
}
