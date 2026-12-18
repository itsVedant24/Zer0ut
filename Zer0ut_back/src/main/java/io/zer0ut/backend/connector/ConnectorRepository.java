package io.zer0ut.backend.connector;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ConnectorRepository extends JpaRepository<Connector, String> {
    List<Connector> findAllByOrganizationIdOrderByCreatedAtDesc(String organizationId);
    Optional<Connector> findByIdAndOrganizationId(String id, String organizationId);
}
