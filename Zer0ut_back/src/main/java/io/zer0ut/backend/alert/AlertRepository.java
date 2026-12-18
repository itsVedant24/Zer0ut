package io.zer0ut.backend.alert;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface AlertRepository extends JpaRepository<Alert, String> {

    Optional<Alert> findByIdAndOrganizationId(String id, String organizationId);

    Optional<Alert> findFirstByOrganizationIdAndProductIdAndWarehouseIdAndTypeAndStatusIn(
            String organizationId,
            String productId,
            String warehouseId,
            AlertType type,
            Collection<AlertStatus> statuses
    );

    @Modifying
    @Query("""
        UPDATE Alert a SET a.status = 'RESOLVED', a.resolvedAt = :now
        WHERE a.organizationId = :orgId
          AND a.product.id = :productId
          AND a.warehouse.id = :warehouseId
          AND a.type = :type
          AND a.status IN ('OPEN', 'ACKNOWLEDGED')
    """)
    int resolveActiveAlerts(
            @Param("orgId") String orgId,
            @Param("productId") String productId,
            @Param("warehouseId") String warehouseId,
            @Param("type") AlertType type,
            @Param("now") Instant now
    );

    @Query("""
        SELECT a FROM Alert a
        JOIN FETCH a.product p
        LEFT JOIN FETCH a.warehouse w
        WHERE a.organizationId = :orgId
          AND (:status IS NULL OR a.status = :status)
          AND (:type IS NULL OR a.type = :type)
          AND (:severity IS NULL OR a.severity = :severity)
        ORDER BY a.status ASC, a.createdAt DESC
    """)
    List<Alert> searchAlerts(
            @Param("orgId") String orgId,
            @Param("status") AlertStatus status,
            @Param("type") AlertType type,
            @Param("severity") AlertSeverity severity,
            Pageable pageable
    );

    @Query("""
        SELECT a.type AS type, COUNT(a) AS count
        FROM Alert a
        WHERE a.organizationId = :orgId AND a.status IN ('OPEN', 'ACKNOWLEDGED')
        GROUP BY a.type
    """)
    List<AlertTypeCountProjection> countActiveByType(@Param("orgId") String orgId);

    interface AlertTypeCountProjection {
        AlertType getType();
        Long getCount();
    }
}
