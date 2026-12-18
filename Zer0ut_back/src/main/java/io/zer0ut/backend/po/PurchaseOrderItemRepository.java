package io.zer0ut.backend.po;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface PurchaseOrderItemRepository extends JpaRepository<PurchaseOrderItem, String> {

    @Query("""
        SELECT i FROM PurchaseOrderItem i
        JOIN FETCH i.product p
        JOIN FETCH i.warehouse w
        WHERE i.purchaseOrder.id IN :poIds
    """)
    List<PurchaseOrderItem> findByPoIdsWithDetails(@Param("poIds") Collection<String> poIds);

    interface IncomingQtyProjection {
        String getProductId();
        String getWarehouseId();
        Long getIncomingQty();
    }

    @Query("""
        SELECT i.product.id AS productId,
               i.warehouse.id AS warehouseId,
               COALESCE(SUM(i.orderedQty - i.receivedQty), 0) AS incomingQty
        FROM PurchaseOrderItem i
        JOIN i.purchaseOrder po
        WHERE i.organizationId = :orgId
          AND po.status IN ('DRAFT', 'APPROVED', 'SENT_TO_SUPPLIER', 'PARTIALLY_RECEIVED')
        GROUP BY i.product.id, i.warehouse.id
    """)
    List<IncomingQtyProjection> sumIncomingQtyGrouped(@Param("orgId") String orgId);
}
