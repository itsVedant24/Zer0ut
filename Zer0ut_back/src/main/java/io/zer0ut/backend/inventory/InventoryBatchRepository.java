package io.zer0ut.backend.inventory;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface InventoryBatchRepository extends JpaRepository<InventoryBatch, String> {

    Optional<InventoryBatch> findByIdAndOrganizationIdAndProductIdAndWarehouseId(
            String id, String organizationId, String productId, String warehouseId);

    Optional<InventoryBatch> findByOrganizationIdAndProductIdAndWarehouseIdAndBatchNumber(
            String organizationId, String productId, String warehouseId, String batchNumber);

    @Query("""
        SELECT b FROM InventoryBatch b
        WHERE b.organizationId = :orgId
          AND b.product.id = :productId
          AND b.warehouse.id = :warehouseId
          AND b.remainingQty > 0
          AND b.expiryDate IS NOT NULL
          AND b.expiryDate <= :cutoff
        ORDER BY b.expiryDate ASC
    """)
    Optional<InventoryBatch> findEarliestExpiringBatch(
            @Param("orgId") String orgId,
            @Param("productId") String productId,
            @Param("warehouseId") String warehouseId,
            @Param("cutoff") Instant cutoff
    );

    @Query("""
        SELECT b FROM InventoryBatch b
        WHERE b.organizationId = :orgId
          AND b.product.id = :productId
          AND b.warehouse.id = :warehouseId
          AND b.remainingQty > 0
        ORDER BY b.expiryDate ASC NULLS LAST, b.receivedAt ASC
    """)
    List<InventoryBatch> findAvailableBatchesFefo(
            @Param("orgId") String orgId,
            @Param("productId") String productId,
            @Param("warehouseId") String warehouseId
    );
}
