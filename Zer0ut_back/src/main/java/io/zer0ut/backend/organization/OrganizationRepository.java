package io.zer0ut.backend.organization;

import org.springframework.data.jpa.repository.JpaRepository;

public interface OrganizationRepository extends JpaRepository<Organization, String> {
    boolean existsBySlug(String slug);
}
