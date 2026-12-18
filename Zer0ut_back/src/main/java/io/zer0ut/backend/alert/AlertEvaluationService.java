package io.zer0ut.backend.alert;

import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.inventory.InventoryBalance;
import io.zer0ut.backend.inventory.InventoryBalanceRepository;
import io.zer0ut.backend.inventory.InventoryBatch;
import io.zer0ut.backend.inventory.InventoryBatchRepository;
import io.zer0ut.backend.inventory.InventoryLedgerRepository;
import io.zer0ut.backend.inventory.LedgerEventType;
import io.zer0ut.backend.warehouse.Warehouse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Service
public class AlertEvaluationService {

    private static final int EXPIRY_WARNING_DAYS = 30;
    private static final int EXPIRY_CRITICAL_DAYS = 7;

    private final AlertRepository alertRepository;
    private final InventoryBalanceRepository balanceRepository;
    private final InventoryBatchRepository batchRepository;
    private final InventoryLedgerRepository ledgerRepository;

    public AlertEvaluationService(
            AlertRepository alertRepository,
            InventoryBalanceRepository balanceRepository,
            InventoryBatchRepository batchRepository,
            InventoryLedgerRepository ledgerRepository
    ) {
        this.alertRepository = alertRepository;
        this.balanceRepository = balanceRepository;
        this.batchRepository = batchRepository;
        this.ledgerRepository = ledgerRepository;
    }

    public void evaluateForProductWarehouse(
            String orgId,
            Product product,
            Warehouse warehouse,
            InventoryBalance balance
    ) {
        if (!product.isActive()) return;

        int availableQty = balance != null ? balance.getAvailableQty() : 0;
        int onHandQty = balance != null ? balance.getOnHandQty() : 0;
        String whLabel = warehouse.getName() + " (" + warehouse.getCode() + ")";
        Instant now = Instant.now();

        // 1. LOW_STOCK
        if (availableQty <= product.getReorderPointStatic()) {
            AlertSeverity severity = availableQty <= 0 ? AlertSeverity.CRITICAL : AlertSeverity.WARNING;
            String msg = availableQty <= 0
                    ? product.getSkuCode() + " (" + product.getName() + ") is out of stock at " + whLabel
                    : product.getSkuCode() + " (" + product.getName() + ") is low at " + whLabel
                      + ": " + availableQty + " available (reorder point: " + product.getReorderPointStatic() + ")";
            ensureAlertOpen(orgId, product, warehouse, AlertType.LOW_STOCK, severity, msg);
        } else {
            alertRepository.resolveActiveAlerts(orgId, product.getId(), warehouse.getId(), AlertType.LOW_STOCK, now);
        }

        // 2. EXPIRY_WARNING
        if (product.isHasExpiry()) {
            Instant warningCutoff = now.plus(Duration.ofDays(EXPIRY_WARNING_DAYS));
            Instant criticalCutoff = now.plus(Duration.ofDays(EXPIRY_CRITICAL_DAYS));
            Optional<InventoryBatch> expiringOpt = batchRepository.findEarliestExpiringBatch(
                    orgId, product.getId(), warehouse.getId(), warningCutoff);

            if (expiringOpt.isPresent() && expiringOpt.get().getExpiryDate() != null) {
                InventoryBatch batch = expiringOpt.get();
                boolean critical = !batch.getExpiryDate().isAfter(criticalCutoff);
                long daysLeft = Duration.between(now, batch.getExpiryDate()).toDays();
                String msg = daysLeft <= 0
                        ? "Batch " + batch.getBatchNumber() + " of " + product.getSkuCode() + " at " + whLabel
                          + " has expired (" + batch.getRemainingQty() + " units)"
                        : "Batch " + batch.getBatchNumber() + " of " + product.getSkuCode() + " at " + whLabel
                          + " expires in " + daysLeft + "d (" + batch.getRemainingQty() + " units)";
                ensureAlertOpen(
                        orgId, product, warehouse, AlertType.EXPIRY_WARNING,
                        critical ? AlertSeverity.CRITICAL : AlertSeverity.WARNING, msg
                );
            } else {
                alertRepository.resolveActiveAlerts(orgId, product.getId(), warehouse.getId(), AlertType.EXPIRY_WARNING, now);
            }
        }

        // 3. DEAD_STOCK
        if (onHandQty > 0) {
            Instant cutoff = now.minus(Duration.ofDays(product.getDeadStockDaysThreshold()));
            boolean hasRecentSale = ledgerRepository
                    .existsByOrganizationIdAndProductIdAndWarehouseIdAndTypeAndCreatedAtGreaterThanEqual(
                            orgId, product.getId(), warehouse.getId(), LedgerEventType.SALE, cutoff);
            Optional<Instant> oldestOpt = ledgerRepository.findOldestEntryTimestamp(
                    orgId, product.getId(), warehouse.getId());
            boolean hasAgedStock = oldestOpt.isPresent() && !oldestOpt.get().isAfter(cutoff);

            if (!hasRecentSale && hasAgedStock) {
                String msg = product.getSkuCode() + " (" + product.getName() + ") at " + whLabel
                        + " has " + onHandQty + " units with no sales in " + product.getDeadStockDaysThreshold() + "+ days";
                ensureAlertOpen(orgId, product, warehouse, AlertType.DEAD_STOCK, AlertSeverity.INFO, msg);
            } else {
                alertRepository.resolveActiveAlerts(orgId, product.getId(), warehouse.getId(), AlertType.DEAD_STOCK, now);
            }
        } else {
            alertRepository.resolveActiveAlerts(orgId, product.getId(), warehouse.getId(), AlertType.DEAD_STOCK, now);
        }
    }

    @Transactional
    public int scanOrganizationAlerts(String orgId) {
        List<InventoryBalance> balances = balanceRepository.findAllForApiV1(orgId, null, null);
        for (InventoryBalance b : balances) {
            evaluateForProductWarehouse(orgId, b.getProduct(), b.getWarehouse(), b);
        }
        return balances.size();
    }

    private void ensureAlertOpen(
            String orgId,
            Product product,
            Warehouse warehouse,
            AlertType type,
            AlertSeverity severity,
            String message
    ) {
        Optional<Alert> existingOpt = alertRepository
                .findFirstByOrganizationIdAndProductIdAndWarehouseIdAndTypeAndStatusIn(
                        orgId, product.getId(), warehouse.getId(), type,
                        List.of(AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED));

        if (existingOpt.isPresent()) {
            Alert existing = existingOpt.get();
            if (existing.getSeverity() != severity || !existing.getMessage().equals(message)) {
                existing.setSeverity(severity);
                existing.setMessage(message);
                alertRepository.save(existing);
            }
            return;
        }

        Alert alert = new Alert();
        alert.setOrganizationId(orgId);
        alert.setProduct(product);
        alert.setWarehouse(warehouse);
        alert.setType(type);
        alert.setSeverity(severity);
        alert.setMessage(message);
        alert.setStatus(AlertStatus.OPEN);
        alertRepository.save(alert);
    }
}
