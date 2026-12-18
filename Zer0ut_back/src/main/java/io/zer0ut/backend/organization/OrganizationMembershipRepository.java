package io.zer0ut.backend.organization;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface OrganizationMembershipRepository extends JpaRepository<OrganizationMembership, String> {

    @Query("""
        SELECT m FROM OrganizationMembership m
        JOIN FETCH m.user u
        JOIN FETCH m.organization o
        WHERE u.id = :userId AND o.id = :organizationId
    """)
    Optional<OrganizationMembership> findWithUserAndOrg(@Param("userId") String userId, @Param("organizationId") String organizationId);

    @Query("""
        SELECT m FROM OrganizationMembership m
        JOIN FETCH m.user u
        JOIN FETCH m.organization o
        WHERE LOWER(u.email) = LOWER(:email)
        ORDER BY m.createdAt ASC
    """)
    List<OrganizationMembership> findAllByUserEmailWithDetails(@Param("email") String email);

    @Query("""
        SELECT m FROM OrganizationMembership m
        JOIN FETCH m.user u
        WHERE m.organization.id = :organizationId
        ORDER BY m.createdAt ASC
    """)
    List<OrganizationMembership> findAllByOrganizationIdWithUser(@Param("organizationId") String organizationId);

    Optional<OrganizationMembership> findByIdAndOrganizationId(String id, String organizationId);
    boolean existsByUserIdAndOrganizationId(String userId, String organizationId);
}
