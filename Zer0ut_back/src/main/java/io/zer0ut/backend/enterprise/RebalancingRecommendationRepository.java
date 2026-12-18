package io.zer0ut.backend.enterprise;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface RebalancingRecommendationRepository extends JpaRepository<RebalancingRecommendation, String> {

    @Query("""
        SELECT r FROM RebalancingRecommendation r
        JOIN FETCH r.product p
        JOIN FETCH r.sourceWarehouse sw
        JOIN FETCH r.targetWarehouse tw
        WHERE r.organizationId = :orgId
          AND (:status IS NULL OR r.status = :status)
        ORDER BY r.createdAt DESC
    """)
    List<RebalancingRecommendation> findAllWithDetails(
            @Param("orgId") String orgId,
            @Param("status") RebalancingRecommendation.Status status
    );

    @Query("""
        SELECT r FROM RebalancingRecommendation r
        JOIN FETCH r.product p
        JOIN FETCH r.sourceWarehouse sw
        JOIN FETCH r.targetWarehouse tw
        WHERE r.id = :id AND r.organizationId = :orgId
    """)
    Optional<RebalancingRecommendation> findByIdAndOrgWithDetails(@Param("id") String id, @Param("orgId") String orgId);
}
