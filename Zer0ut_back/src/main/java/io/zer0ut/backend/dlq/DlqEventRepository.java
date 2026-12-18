package io.zer0ut.backend.dlq;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface DlqEventRepository extends JpaRepository<DlqEvent, String> {
    List<DlqEvent> findTop100ByOrganizationIdOrderByCreatedAtDesc(String organizationId);
    Optional<DlqEvent> findByIdAndOrganizationId(String id, String organizationId);
}
