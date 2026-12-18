package io.zer0ut.backend.alert;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface AlertRoutingRuleRepository extends JpaRepository<AlertRoutingRule, String> {
    List<AlertRoutingRule> findAllByOrganizationIdOrderByCreatedAtDesc(String organizationId);
    List<AlertRoutingRule> findAllByOrganizationIdAndEnabledTrue(String organizationId);
    Optional<AlertRoutingRule> findByIdAndOrganizationId(String id, String organizationId);
}
