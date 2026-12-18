package io.zer0ut.backend.billing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;

public interface InvoiceItemRepository extends JpaRepository<InvoiceItem, String> {

    List<InvoiceItem> findByInvoiceIdIn(Collection<String> invoiceIds);

    interface CategorySalesProjection {
        String getCategory();
        BigDecimal getSales();
        Long getUnits();
    }

    @Query("""
        SELECT p.category AS category,
               COALESCE(SUM(ii.lineTotal), 0) AS sales,
               COALESCE(SUM(ii.quantity), 0) AS units
        FROM InvoiceItem ii
        JOIN ii.invoice inv
        JOIN io.zer0ut.backend.catalog.Product p ON p.id = ii.productId
        WHERE ii.organizationId = :orgId AND inv.status = 'PAID'
        GROUP BY p.category
        ORDER BY sales DESC
    """)
    List<CategorySalesProjection> aggregateCategorySales(@Param("orgId") String orgId);
}
