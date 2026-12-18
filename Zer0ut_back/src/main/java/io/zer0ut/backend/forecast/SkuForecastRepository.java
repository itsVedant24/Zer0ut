package io.zer0ut.backend.forecast;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface SkuForecastRepository extends JpaRepository<SkuForecast, String> {

    @Query("""
        SELECT f FROM SkuForecast f
        JOIN FETCH f.product p
        JOIN FETCH f.warehouse w
        WHERE f.organizationId = :orgId
          AND f.runId = :runId
        ORDER BY p.skuCode ASC, w.code ASC, f.forecastDate ASC
    """)
    List<SkuForecast> findAllByRunIdWithDetails(@Param("orgId") String orgId, @Param("runId") String runId);
}
