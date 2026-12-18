package io.zer0ut.backend.inventory;

import io.zer0ut.backend.alert.AlertEvaluationService;
import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.catalog.ProductRepository;
import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.organization.User;
import io.zer0ut.backend.organization.UserRepository;
import io.zer0ut.backend.warehouse.Warehouse;
import io.zer0ut.backend.warehouse.WarehouseRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
public class LedgerService {

    private static final Logger log = LoggerFactory.getLogger(LedgerService.class);

    private final InventoryLedgerRepository ledgerRepository;
    private final InventoryBalanceRepository balanceRepository;
    private final InventoryBatchRepository batchRepository;
    private final ProductRepository productRepository;
    private final WarehouseRepository warehouseRepository;
    private final UserRepository userRepository;
    private final AlertEvaluationService alertEvaluationService;

    public LedgerService(
            InventoryLedgerRepository ledgerRepository,
            InventoryBalanceRepository balanceRepository,
            InventoryBatchRepository batchRepository,
            ProductRepository productRepository,
            WarehouseRepository warehouseRepository,
            UserRepository userRepository,
            AlertEvaluationService alertEvaluationService
    ) {
        this.ledgerRepository = ledgerRepository;
        this.balanceRepository = balanceRepository;
        this.batchRepository = batchRepository;
        this.productRepository = productRepository;
        this.warehouseRepository = warehouseRepository;
        this.userRepository = userRepository;
        this.alertEvaluationService = alertEvaluationService;
    }

    /**
     * Pure quantity normalization matching domain rules.
     */
    public static int normalizeSignedDelta(LedgerEventType type, int quantityOrDelta) {
        if (quantityOrDelta == 0) {
            throw ApiException.badRequest("Quantity delta must be a non-zero integer");
        }
        return switch (type) {
            case STOCK_IN, TRANSFER_IN, RETURN -> {
                if (quantityOrDelta < 0) {
                    throw ApiException.badRequest(type + " requires a positive quantity");
                }
                yield quantityOrDelta;
            }
            case SALE, TRANSFER_OUT, DAMAGED -> quantityOrDelta > 0 ? -quantityOrDelta : quantityOrDelta;
            case ADJUSTMENT -> quantityOrDelta;
        };
    }

    public record BalanceState(int onHandQty, int reservedQty, int availableQty) {}

    /**
     * Pure balance transition math with negative-stock prevention.
     */
    public static BalanceState computeNextBalance(
            int currentOnHand,
            int currentReserved,
            int signedDelta,
            boolean allowNegative
    ) {
        int nextOnHand = currentOnHand + signedDelta;
        int nextAvailable = nextOnHand - currentReserved;

        if (!allowNegative) {
            if (nextOnHand < 0) {
                throw ApiException.insufficientStock(
                        "Insufficient stock: on-hand (" + currentOnHand + ") + delta (" + signedDelta + ") = " + nextOnHand
                );
            }
            if (nextAvailable < 0) {
                throw ApiException.insufficientStock(
                        "Insufficient available stock: available (" + (currentOnHand - currentReserved)
                        + ") + delta (" + signedDelta + ") = " + nextAvailable
                );
            }
        }
        return new BalanceState(nextOnHand, currentReserved, nextAvailable);
    }

    public record RecordEventCommand(
            String organizationId,
            String productId,
            String warehouseId,
            LedgerEventType type,
            int quantityDelta,
            String batchId,
            String batchNumber,
            Instant expiryDate,
            String referenceType,
            String referenceId,
            String notes,
            String actorUserId,
            boolean allowNegative
    ) {}

    public record LedgerMutationResult(InventoryLedger ledgerEntry, InventoryBalance balance) {}

    public record TransferCommand(
            String organizationId,
            String productId,
            String fromWarehouseId,
            String toWarehouseId,
            int quantity,
            String notes,
            String actorUserId
    ) {}

    public record TransferResult(
            String transferRefId,
            InventoryLedger outEntry,
            InventoryLedger inEntry,
            InventoryBalance fromBalance,
            InventoryBalance toBalance
    ) {}

    @Transactional
    public LedgerMutationResult recordLedgerEvent(RecordEventCommand cmd) {
        int signedDelta = normalizeSignedDelta(cmd.type(), cmd.quantityDelta());

        Product product = productRepository.findByIdAndOrganizationId(cmd.productId(), cmd.organizationId())
                .orElseThrow(() -> ApiException.notFound("Product not found in organization"));
        Warehouse warehouse = warehouseRepository.findByIdAndOrganizationId(cmd.warehouseId(), cmd.organizationId())
                .orElseThrow(() -> ApiException.notFound("Warehouse not found in organization"));

        InventoryBatch resolvedBatch = resolveBatch(cmd, product, warehouse, signedDelta);

        InventoryBalance balance = balanceRepository
                .findForUpdate(cmd.organizationId(), product.getId(), warehouse.getId())
                .or(() -> balanceRepository.findByOrganizationIdAndProductIdAndWarehouseId(
                        cmd.organizationId(), product.getId(), warehouse.getId()))
                .orElseGet(() -> {
                    InventoryBalance b = new InventoryBalance();
                    b.setOrganizationId(cmd.organizationId());
                    b.setProduct(product);
                    b.setWarehouse(warehouse);
                    return b;
                });

        BalanceState next = computeNextBalance(
                balance.getOnHandQty(), balance.getReservedQty(), signedDelta, cmd.allowNegative());

        User actor = cmd.actorUserId() != null
                ? userRepository.findById(cmd.actorUserId()).orElse(null)
                : null;

        InventoryLedger entry = new InventoryLedger();
        entry.setOrganizationId(cmd.organizationId());
        entry.setProduct(product);
        entry.setWarehouse(warehouse);
        entry.setBatch(resolvedBatch);
        entry.setType(cmd.type());
        entry.setQuantityDelta(signedDelta);
        entry.setReferenceType(cmd.referenceType() != null ? cmd.referenceType() : "MANUAL");
        entry.setReferenceId(cmd.referenceId() != null ? cmd.referenceId() : "");
        entry.setNotes(cmd.notes() != null ? cmd.notes() : "");
        entry.setCreatedBy(actor);
        InventoryLedger savedEntry = ledgerRepository.save(entry);

        balance.setOnHandQty(next.onHandQty());
        balance.setAvailableQty(next.availableQty());
        balance.setLastUpdatedAt(Instant.now());
        InventoryBalance savedBalance = balanceRepository.save(balance);

        alertEvaluationService.evaluateForProductWarehouse(cmd.organizationId(), product, warehouse, savedBalance);
        logLedgerAuditAsync(cmd.organizationId(), product.getSkuCode(), warehouse.getCode(), cmd.type(), signedDelta);

        return new LedgerMutationResult(savedEntry, savedBalance);
    }

    @Transactional
    public TransferResult transferStock(TransferCommand cmd) {
        if (cmd.fromWarehouseId().equals(cmd.toWarehouseId())) {
            throw ApiException.badRequest("Source and destination warehouses must be different");
        }
        if (cmd.quantity() <= 0) {
            throw ApiException.badRequest("Transfer quantity must be a positive integer");
        }

        String transferRefId = "TRF-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();

        LedgerMutationResult out = recordLedgerEvent(new RecordEventCommand(
                cmd.organizationId(),
                cmd.productId(),
                cmd.fromWarehouseId(),
                LedgerEventType.TRANSFER_OUT,
                -cmd.quantity(),
                null,
                null,
                null,
                "TRANSFER",
                transferRefId,
                cmd.notes() != null && !cmd.notes().isBlank() ? cmd.notes() : "Transfer to warehouse " + cmd.toWarehouseId(),
                cmd.actorUserId(),
                false
        ));

        LedgerMutationResult in = recordLedgerEvent(new RecordEventCommand(
                cmd.organizationId(),
                cmd.productId(),
                cmd.toWarehouseId(),
                LedgerEventType.TRANSFER_IN,
                cmd.quantity(),
                null,
                null,
                null,
                "TRANSFER",
                transferRefId,
                cmd.notes() != null && !cmd.notes().isBlank() ? cmd.notes() : "Transfer from warehouse " + cmd.fromWarehouseId(),
                cmd.actorUserId(),
                false
        ));

        return new TransferResult(transferRefId, out.ledgerEntry(), in.ledgerEntry(), out.balance(), in.balance());
    }

    private InventoryBatch resolveBatch(
            RecordEventCommand cmd,
            Product product,
            Warehouse warehouse,
            int signedDelta
    ) {
        if (cmd.batchId() != null && !cmd.batchId().isBlank()) {
            InventoryBatch batch = batchRepository
                    .findByIdAndOrganizationIdAndProductIdAndWarehouseId(
                            cmd.batchId(), cmd.organizationId(), product.getId(), warehouse.getId())
                    .orElseThrow(() -> ApiException.notFound("Batch not found for product and warehouse"));
            int nextBatchQty = batch.getRemainingQty() + signedDelta;
            if (!cmd.allowNegative() && nextBatchQty < 0) {
                throw ApiException.insufficientStock("Insufficient batch quantity in batch " + batch.getBatchNumber());
            }
            batch.setRemainingQty(nextBatchQty);
            return batchRepository.save(batch);
        }

        if (cmd.batchNumber() != null && !cmd.batchNumber().isBlank() && signedDelta > 0) {
            InventoryBatch batch = batchRepository
                    .findByOrganizationIdAndProductIdAndWarehouseIdAndBatchNumber(
                            cmd.organizationId(), product.getId(), warehouse.getId(), cmd.batchNumber())
                    .orElseGet(() -> {
                        InventoryBatch b = new InventoryBatch();
                        b.setOrganizationId(cmd.organizationId());
                        b.setProduct(product);
                        b.setWarehouse(warehouse);
                        b.setBatchNumber(cmd.batchNumber());
                        return b;
                    });
            batch.setRemainingQty(batch.getRemainingQty() + signedDelta);
            if (cmd.expiryDate() != null) {
                batch.setExpiryDate(cmd.expiryDate());
            }
            return batchRepository.save(batch);
        }

        return null;
    }

    @Async("zer0utAsyncExecutor")
    protected void logLedgerAuditAsync(String orgId, String sku, String whCode, LedgerEventType type, int delta) {
        log.info("ledger_event org={} sku={} warehouse={} type={} delta={}", orgId, sku, whCode, type, delta);
    }
}
