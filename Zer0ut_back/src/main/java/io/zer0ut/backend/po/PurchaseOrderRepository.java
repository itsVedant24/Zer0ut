package io.zer0ut.backend.po;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, String> {

    @Query("""
        SELECT po FROM PurchaseOrder po
        JOIN FETCH po.supplier s
        WHERE po.organizationId = :orgId
          AND (:status IS NULL OR po.status = :status)
        ORDER BY po.createdAt DESC
    """)
    List<PurchaseOrder> findAllWithSupplier(
            @Param("orgId") String orgId,
            @Param("status") PurchaseOrder.Status status
    );

    @Query("""
        SELECT po FROM PurchaseOrder po
        JOIN FETCH po.supplier s
        WHERE po.id = :id AND po.organizationId = :orgId
    """)
    Optional<PurchaseOrder> findByIdAndOrgWithSupplier(@Param("id") String id, @Param("orgId") String orgId);

    long countByOrganizationId(String organizationId);
}
