package io.zer0ut.backend.enterprise;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface SsoConfigRepository extends JpaRepository<SsoConfig, String> {
    Optional<SsoConfig> findByOrganizationId(String organizationId);
}
