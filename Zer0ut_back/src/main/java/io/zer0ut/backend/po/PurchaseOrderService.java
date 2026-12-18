package io.zer0ut.backend.po;

import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.RealtimeEventPublisher;
import io.zer0ut.backend.forecast.ForecastRun;
import io.zer0ut.backend.forecast.ForecastRunRepository;
import io.zer0ut.backend.forecast.SkuForecast;
import io.zer0ut.backend.forecast.SkuForecastRepository;
import io.zer0ut.backend.inventory.InventoryBalance;
import io.zer0ut.backend.inventory.InventoryBalanceRepository;
import io.zer0ut.backend.inventory.LedgerEventType;
import io.zer0ut.backend.inventory.LedgerService;
import io.zer0ut.backend.supplier.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class PurchaseOrderService {

    private static final Logger log = LoggerFactory.getLogger(PurchaseOrderService.class);

    private final PurchaseOrderRepository poRepository;
    private final PurchaseOrderItemRepository poItemRepository;
    private final InventoryBalanceRepository balanceRepository;
    private final ForecastRunRepository forecastRunRepository;
    private final SkuForecastRepository skuForecastRepository;
    private final LedgerService ledgerService;
    private final RealtimeEventPublisher eventPublisher;

    public PurchaseOrderService(
            PurchaseOrderRepository poRepository,
            PurchaseOrderItemRepository poItemRepository,
            InventoryBalanceRepository balanceRepository,
            ForecastRunRepository forecastRunRepository,
            SkuForecastRepository skuForecastRepository,
            LedgerService ledgerService,
            RealtimeEventPublisher eventPublisher
    ) {
        this.poRepository = poRepository;
        this.poItemRepository = poItemRepository;
        this.balanceRepository = balanceRepository;
        this.forecastRunRepository = forecastRunRepository;
        this.skuForecastRepository = skuForecastRepository;
        this.ledgerService = ledgerService;
        this.eventPublisher = eventPublisher;
    }

    public record RoundedOrderQty(int orderedQty, int moqApplied, int casePackApplied, String reason) {}

    /**
     * Pure MOQ + case-pack rounding helper with human-readable audit explanation.
     */
    public static RoundedOrderQty applyMoqAndCasePack(int requestedQty, int moq, int casePack) {
        int safeMoq = Math.max(1, moq);
        int safePack = Math.max(1, casePack);
        int afterMoq = Math.max(requestedQty, safeMoq);
        int packs = (int) Math.ceil((double) afterMoq / safePack);
        int finalQty = packs * safePack;

        List<String> notes = new ArrayList<>();
        if (afterMoq > requestedQty) notes.add("Raised to MOQ " + safeMoq);
        if (finalQty > afterMoq) notes.add("Rounded up to case-pack of " + safePack);
        String reason = notes.isEmpty() ? "Exact net requirement" : String.join("; ", notes);
        return new RoundedOrderQty(finalQty, safeMoq, safePack, reason);
    }

    @Transactional
    public List<PurchaseOrder> generateDrafts(String orgId) {
        List<InventoryBalance> balances = balanceRepository.findAllForApiV1(orgId, null, null);
        if (balances.isEmpty()) return List.of();

        // Map latest dynamic ROP per product:warehouse if a completed forecast exists
        Map<String, Integer> dynamicRopMap = new HashMap<>();
        forecastRunRepository
                .findFirstByOrganizationIdAndStatusOrderByStartedAtDesc(orgId, ForecastRun.Status.COMPLETED)
                .ifPresent(run -> {
                    for (SkuForecast f : skuForecastRepository.findAllByRunIdWithDetails(orgId, run.getId())) {
                        dynamicRopMap.putIfAbsent(
                                f.getProduct().getId() + ":" + f.getWarehouse().getId(),
                                f.getDynamicReorderPoint()
                        );
                    }
                });

        Map<String, Integer> incomingByKey = new HashMap<>();
        for (var row : poItemRepository.sumIncomingQtyGrouped(orgId)) {
            incomingByKey.put(
                    row.getProductId() + ":" + row.getWarehouseId(),
                    row.getIncomingQty() != null ? row.getIncomingQty().intValue() : 0
            );
        }

        // Group lines by supplier
        Map<Supplier, List<PurchaseOrderItem>> itemsBySupplier = new LinkedHashMap<>();

        for (InventoryBalance b : balances) {
            Product p = b.getProduct();
            if (!p.isActive() || p.getSupplier() == null) continue;

            String key = p.getId() + ":" + b.getWarehouse().getId();
            int rop = dynamicRopMap.getOrDefault(key, p.getReorderPointStatic());
            int incoming = incomingByKey.getOrDefault(key, 0);
            int effectiveStock = b.getAvailableQty() + incoming;

            if (effectiveStock <= rop) {
                int targetStock = Math.max(rop * 2, rop + 10);
                int rawNeed = Math.max(1, targetStock - effectiveStock);
                RoundedOrderQty rounded = applyMoqAndCasePack(
                        rawNeed,
                        p.getSupplier().getMoqDefault(),
                        p.getCasePackQty()
                );

                PurchaseOrderItem item = new PurchaseOrderItem();
                item.setOrganizationId(orgId);
                item.setProduct(p);
                item.setWarehouse(b.getWarehouse());
                item.setRequestedQty(rawNeed);
                item.setMoqApplied(rounded.moqApplied());
                item.setCasePackApplied(rounded.casePackApplied());
                item.setOrderedQty(rounded.orderedQty());
                item.setUnitCost(p.getUnitCost());
                item.setAdjustmentReason(rounded.reason());

                itemsBySupplier.computeIfAbsent(p.getSupplier(), k -> new ArrayList<>()).add(item);
            }
        }

        List<PurchaseOrder> createdPos = new ArrayList<>();
        long seq = poRepository.countByOrganizationId(orgId) + 1;

        for (Map.Entry<Supplier, List<PurchaseOrderItem>> entry : itemsBySupplier.entrySet()) {
            Supplier sup = entry.getKey();
            List<PurchaseOrderItem> items = entry.getValue();

            PurchaseOrder po = new PurchaseOrder();
            po.setOrganizationId(orgId);
            po.setSupplier(sup);
            po.setPoNumber(String.format("PO-%05d", seq++));
            po.setStatus(PurchaseOrder.Status.DRAFT);
            po.setNotes("Auto-generated from dynamic reorder-point scan");

            BigDecimal total = items.stream()
                    .map(i -> i.getUnitCost().multiply(BigDecimal.valueOf(i.getOrderedQty())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            po.setTotalAmount(total);
            po = poRepository.save(po);

            for (PurchaseOrderItem item : items) {
                item.setPurchaseOrder(po);
            }
            poItemRepository.saveAll(items);
            createdPos.add(po);
        }

        if (!createdPos.isEmpty()) {
            eventPublisher.publish(orgId, "PO_DRAFT_CREATED", "Draft POs generated",
                    createdPos.size() + " supplier purchase order draft(s) ready for approval");
        }
        return createdPos;
    }

    @Transactional
    public PurchaseOrder approveAndSend(String orgId, String poId, String actorUserId) {
        PurchaseOrder po = poRepository.findByIdAndOrgWithSupplier(poId, orgId)
                .orElseThrow(() -> ApiException.notFound("Purchase order not found"));
        if (po.getStatus() != PurchaseOrder.Status.DRAFT) {
            throw ApiException.conflict("Only DRAFT purchase orders can be approved and dispatched");
        }

        po.setStatus(PurchaseOrder.Status.SENT_TO_SUPPLIER);
        po.setApprovedBy(actorUserId);
        po.setApprovedAt(Instant.now());
        po.setSentAt(Instant.now());
        po = poRepository.save(po);

        log.info("po_email_dispatched org={} poNumber={} supplierEmail={}",
                orgId, po.getPoNumber(), po.getSupplier().getEmail());
        eventPublisher.publish(orgId, "PO_SENT", "PO " + po.getPoNumber() + " dispatched",
                "Sent to " + po.getSupplier().getName());
        return po;
    }

    @Transactional
    public PurchaseOrder markReceived(String orgId, String poId, String actorUserId) {
        PurchaseOrder po = poRepository.findByIdAndOrgWithSupplier(poId, orgId)
                .orElseThrow(() -> ApiException.notFound("Purchase order not found"));
        if (po.getStatus() == PurchaseOrder.Status.RECEIVED || po.getStatus() == PurchaseOrder.Status.CANCELLED) {
            throw ApiException.conflict("Purchase order is already finalized");
        }

        List<PurchaseOrderItem> items = poItemRepository.findByPoIdsWithDetails(List.of(po.getId()));
        for (PurchaseOrderItem item : items) {
            int remaining = item.getOrderedQty() - item.getReceivedQty();
            if (remaining > 0) {
                ledgerService.recordLedgerEvent(new LedgerService.RecordEventCommand(
                        orgId,
                        item.getProduct().getId(),
                        item.getWarehouse().getId(),
                        LedgerEventType.STOCK_IN,
                        remaining,
                        null,
                        null,
                        null,
                        "PO",
                        po.getPoNumber(),
                        "Received against " + po.getPoNumber(),
                        actorUserId,
                        false
                ));
                item.setReceivedQty(item.getOrderedQty());
            }
        }
        poItemRepository.saveAll(items);
        po.setStatus(PurchaseOrder.Status.RECEIVED);
        po = poRepository.save(po);

        eventPublisher.publish(orgId, "PO_RECEIVED", "PO " + po.getPoNumber() + " received",
                "Stock-in recorded across " + items.size() + " line item(s)");
        return po;
    }
}
