package io.zer0ut.backend.billing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface InvoiceRepository extends JpaRepository<Invoice, String> {

    List<Invoice> findTop50ByOrganizationIdOrderByCreatedAtDesc(String organizationId);
    Optional<Invoice> findByIdAndOrganizationId(String id, String organizationId);
    Optional<Invoice> findByOrganizationIdAndIdempotencyKey(String organizationId, String idempotencyKey);
    long countByOrganizationId(String organizationId);

    interface SalesSummaryProjection {
        Long getInvoicesCount();
        BigDecimal getTotalSales();
    }

    interface DaySalesProjection {
        String getDay();
        BigDecimal getSales();
        Long getOrders();
    }

    @Query("""
        SELECT COUNT(i) AS invoicesCount,
               COALESCE(SUM(i.grandTotal), 0) AS totalSales
        FROM Invoice i
        WHERE i.organizationId = :orgId AND i.status = 'PAID'
    """)
    SalesSummaryProjection aggregateSalesSummary(@Param("orgId") String orgId);

    @Query(value = """
        SELECT TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
               COALESCE(SUM(grand_total), 0) AS sales,
               COUNT(*) AS orders
        FROM invoices
        WHERE organization_id = :orgId
          AND status = 'PAID'
          AND created_at >= NOW() - INTERVAL '30 days'
        GROUP BY day
        ORDER BY day ASC
    """, nativeQuery = true)
    List<DaySalesProjection> aggregateDayWiseSales(@Param("orgId") String orgId);
}
