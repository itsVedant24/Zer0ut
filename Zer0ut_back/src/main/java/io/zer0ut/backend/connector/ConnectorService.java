package io.zer0ut.backend.connector;

import io.zer0ut.backend.catalog.Product;
import io.zer0ut.backend.catalog.ProductRepository;
import io.zer0ut.backend.common.ApiException;
import io.zer0ut.backend.common.RealtimeEventPublisher;
import io.zer0ut.backend.dlq.DlqService;
import io.zer0ut.backend.inventory.LedgerEventType;
import io.zer0ut.backend.inventory.LedgerService;
import io.zer0ut.backend.warehouse.Warehouse;
import io.zer0ut.backend.warehouse.WarehouseRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class ConnectorService {

    private final ConnectorRepository connectorRepository;
    private final ProductRepository productRepository;
    private final WarehouseRepository warehouseRepository;
    private final LedgerService ledgerService;
    private final DlqService dlqService;
    private final RealtimeEventPublisher eventPublisher;

    public ConnectorService(
            ConnectorRepository connectorRepository,
            ProductRepository productRepository,
            WarehouseRepository warehouseRepository,
            LedgerService ledgerService,
            DlqService dlqService,
            RealtimeEventPublisher eventPublisher
    ) {
        this.connectorRepository = connectorRepository;
        this.productRepository = productRepository;
        this.warehouseRepository = warehouseRepository;
        this.ledgerService = ledgerService;
        this.dlqService = dlqService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public List<Connector> list(String orgId) {
        return connectorRepository.findAllByOrganizationIdOrderByCreatedAtDesc(orgId);
    }

    @Transactional
    public Connector create(
            String orgId,
            Connector.Type type,
            String name,
            String configJson,
            String rawCredentials
    ) {
        Connector c = new Connector();
        c.setOrganizationId(orgId);
        c.setType(type);
        c.setName(name.trim());
        c.setStatus(Connector.Status.ACTIVE);
        c.setConfigJson(configJson != null && !configJson.isBlank() ? configJson : "{}");
        c.setEncryptedCredentials(rawCredentials != null ? maskCredential(rawCredentials) : "");
        return connectorRepository.save(c);
    }

    @Transactional
    public Connector triggerSync(String orgId, String connectorId) {
        Connector c = connectorRepository.findByIdAndOrganizationId(connectorId, orgId)
                .orElseThrow(() -> ApiException.notFound("Connector not found"));
        c.setLastSyncAt(Instant.now());
        c.setLastSyncStatus("SUCCESS");
        c.setStatus(Connector.Status.ACTIVE);
        c = connectorRepository.save(c);

        eventPublisher.publish(orgId, "SYNC_COMPLETED", c.getName() + " synced",
                c.getType() + " connector sync finished cleanly");
        return c;
    }

    @Transactional
    public void ingestWebhookSale(
            String orgId,
            String connectorId,
            String skuCode,
            String warehouseCode,
            int quantity,
            String externalOrderId
    ) {
        try {
            Product product = productRepository.findByOrganizationIdAndSkuCodeIgnoreCase(orgId, skuCode)
                    .orElseThrow(() -> ApiException.notFound("Unknown SKU: " + skuCode));
            Warehouse wh = warehouseRepository.findByOrganizationIdAndCodeIgnoreCase(orgId, warehouseCode)
                    .orElseThrow(() -> ApiException.notFound("Unknown warehouse: " + warehouseCode));

            ledgerService.recordLedgerEvent(new LedgerService.RecordEventCommand(
                    orgId, product.getId(), wh.getId(), LedgerEventType.SALE, -Math.abs(quantity),
                    null, null, null, "WEBHOOK_" + connectorId, externalOrderId,
                    "Ingested external order " + externalOrderId, null, false
            ));
        } catch (Exception ex) {
            dlqService.recordFailure(
                    orgId,
                    "WEBHOOK_INGEST",
                    "{\"connectorId\":\"" + connectorId + "\",\"skuCode\":\"" + skuCode + "\",\"qty\":" + quantity + "}",
                    ex.getMessage()
            );
            throw ex;
        }
    }

    private static String maskCredential(String raw) {
        String trimmed = raw.trim();
        if (trimmed.length() <= 6) return "******";
        return trimmed.substring(0, 3) + "****" + trimmed.substring(trimmed.length() - 3);
    }
}
