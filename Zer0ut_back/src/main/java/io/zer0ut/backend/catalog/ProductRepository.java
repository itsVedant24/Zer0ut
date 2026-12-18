package io.zer0ut.backend.catalog;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ProductRepository extends JpaRepository<Product, String>, JpaSpecificationExecutor<Product> {

    Optional<Product> findByIdAndOrganizationId(String id, String organizationId);
    Optional<Product> findByOrganizationIdAndSkuCodeIgnoreCase(String organizationId, String skuCode);
    Optional<Product> findByOrganizationIdAndBarcodeIgnoreCase(String organizationId, String barcode);
    boolean existsByOrganizationIdAndSkuCodeIgnoreCase(String organizationId, String skuCode);
    long countByOrganizationIdAndActiveTrue(String organizationId);

    @Query("""
        SELECT DISTINCT p.category FROM Product p
        WHERE p.organizationId = :orgId
        ORDER BY p.category ASC
    """)
    List<String> findDistinctCategories(@Param("orgId") String orgId);
}
