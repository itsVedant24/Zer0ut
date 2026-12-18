package io.zer0ut.backend.apikey;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ApiKeyRepository extends JpaRepository<ApiKey, String> {
    Optional<ApiKey> findByKeyHash(String keyHash);
    Optional<ApiKey> findByIdAndOrganizationId(String id, String organizationId);
    List<ApiKey> findAllByOrganizationIdOrderByCreatedAtDesc(String organizationId);
}
