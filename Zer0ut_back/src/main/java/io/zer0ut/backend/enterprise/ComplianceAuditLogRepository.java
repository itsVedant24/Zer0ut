package io.zer0ut.backend.enterprise;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ComplianceAuditLogRepository extends JpaRepository<ComplianceAuditLog, String> {
    List<ComplianceAuditLog> findTop200ByOrganizationIdOrderByCreatedAtDesc(String organizationId);
}
