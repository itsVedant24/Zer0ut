package io.zer0ut.backend.inventory;

import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

public interface InventoryLedgerRepository extends JpaRepository<InventoryLedger, String>, JpaSpecificationExecutor<InventoryLedger> {

    default Page<InventoryLedger> searchLedger(
            String orgId,
            String productId,
            String warehouseId,
            LedgerEventType type,
            Instant fromTs,
            Instant toTs,
            Pageable pageable
    ) {
        String normProd = productId != null && !productId.isBlank() ? productId.trim() : null;
        String normWh = warehouseId != null && !warehouseId.isBlank() ? warehouseId.trim() : null;

        Specification<InventoryLedger> spec = (root, query, cb) -> {
            if (query != null && query.getResultType() != Long.class && query.getResultType() != long.class) {
                root.fetch("product", JoinType.LEFT);
                root.fetch("warehouse", JoinType.LEFT);
                root.fetch("createdBy", JoinType.LEFT);
                root.fetch("batch", JoinType.LEFT);
            }
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("organizationId"), orgId));
            if (normProd != null) {
                predicates.add(cb.equal(root.get("product").get("id"), normProd));
            }
            if (normWh != null) {
                predicates.add(cb.equal(root.get("warehouse").get("id"), normWh));
            }
            if (type != null) {
                predicates.add(cb.equal(root.get("type"), type));
            }
            if (fromTs != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), fromTs));
            }
            if (toTs != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), toTs));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        return findAll(spec, pageable);
    }

    @Query("""
    SELECT l FROM InventoryLedger l
    JOIN FETCH l.product p
    JOIN FETCH l.warehouse w
    LEFT JOIN FETCH l.createdBy u
    WHERE l.organizationId = :orgId
    ORDER BY l.createdAt DESC
""")
    List<InventoryLedger> findRecentByOrganizationId(@Param("orgId") String orgId, Pageable pageable);


    boolean existsByOrganizationIdAndProductIdAndWarehouseIdAndTypeAndCreatedAtGreaterThanEqual(
            String orgId, String productId, String warehouseId, LedgerEventType type, Instant since);

    @Query("""
        SELECT MIN(l.createdAt) FROM InventoryLedger l
        WHERE l.organizationId = :orgId AND l.product.id = :productId AND l.warehouse.id = :warehouseId
    """)
    Optional<Instant> findOldestEntryTimestamp(
            @Param("orgId") String orgId,
            @Param("productId") String productId,
            @Param("warehouseId") String warehouseId
    );
}
