package io.zer0ut.backend.inventory;

import jakarta.persistence.LockModeType;
import jakarta.persistence.criteria.JoinType;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface InventoryBalanceRepository extends JpaRepository<InventoryBalance, String>, JpaSpecificationExecutor<InventoryBalance> {

    Optional<InventoryBalance> findByOrganizationIdAndProductIdAndWarehouseId(
            String organizationId, String productId, String warehouseId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT b FROM InventoryBalance b
        WHERE b.organizationId = :orgId
          AND b.product.id = :productId
          AND b.warehouse.id = :warehouseId
    """)
    Optional<InventoryBalance> findForUpdate(
            @Param("orgId") String orgId,
            @Param("productId") String productId,
            @Param("warehouseId") String warehouseId
    );

    @Query("""
        SELECT b FROM InventoryBalance b
        JOIN FETCH b.warehouse w
        WHERE b.organizationId = :orgId
          AND b.product.id IN :productIds
          AND (:warehouseId = '' OR w.id = :warehouseId)
    """)
    List<InventoryBalance> findByProductIdsWithWarehouse(
            @Param("orgId") String orgId,
            @Param("productIds") Collection<String> productIds,
            @Param("warehouseId") String warehouseId
    );

    default List<InventoryBalance> findAllForApiV1(
            String orgId,
            String warehouseCode,
            String skuCode
    ) {
        String normWh = warehouseCode != null && !warehouseCode.isBlank()
                ? warehouseCode.trim().toUpperCase() : null;
        String normSku = skuCode != null && !skuCode.isBlank()
                ? skuCode.trim().toUpperCase() : null;

        Specification<InventoryBalance> spec = (root, query, cb) -> {
            if (query != null && query.getResultType() != Long.class && query.getResultType() != long.class) {
                root.fetch("product", JoinType.LEFT);
                root.fetch("warehouse", JoinType.LEFT);
            }
            var predicates = new java.util.ArrayList<jakarta.persistence.criteria.Predicate>();
            predicates.add(cb.equal(root.get("organizationId"), orgId));
            if (normWh != null) {
                predicates.add(cb.equal(cb.upper(root.get("warehouse").get("code")), normWh));
            }
            if (normSku != null) {
                predicates.add(cb.equal(cb.upper(root.get("product").get("skuCode")), normSku));
            }
            return cb.and(predicates.toArray(new jakarta.persistence.criteria.Predicate[0]));
        };
        return findAll(spec, Sort.by(Sort.Direction.ASC, "warehouse.code", "product.skuCode"));
    }

    List<InventoryBalance> findAllByOrganizationId(String organizationId);

    interface DashboardTotalsProjection {
        Long getTotalUnits();
        BigDecimal getTotalValue();
    }

    interface WarehouseSummaryProjection {
        String getWarehouseId();
        String getCode();
        String getName();
        Long getUnits();
        BigDecimal getValue();
        Long getLowStockCount();
    }

    @Query("""
        SELECT COALESCE(SUM(b.onHandQty), 0) AS totalUnits,
               COALESCE(SUM(b.onHandQty * p.unitCost), 0) AS totalValue
        FROM InventoryBalance b
        JOIN b.product p
        WHERE b.organizationId = :orgId
    """)
    DashboardTotalsProjection aggregateDashboardTotals(@Param("orgId") String orgId);

    @Query("""
        SELECT w.id AS warehouseId,
               w.code AS code,
               w.name AS name,
               COALESCE(SUM(b.onHandQty), 0) AS units,
               COALESCE(SUM(b.onHandQty * p.unitCost), 0) AS value,
               COALESCE(SUM(CASE WHEN b.availableQty <= p.reorderPointStatic THEN 1 ELSE 0 END), 0) AS lowStockCount
        FROM Warehouse w
        LEFT JOIN InventoryBalance b ON b.warehouse.id = w.id AND b.organizationId = :orgId
        LEFT JOIN b.product p
        WHERE w.organizationId = :orgId AND w.active = true
        GROUP BY w.id, w.code, w.name
        ORDER BY w.code ASC
    """)
    List<WarehouseSummaryProjection> aggregateWarehouseDistribution(@Param("orgId") String orgId);
}
