package io.zer0ut.backend.enterprise;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SimulationRunRepository extends JpaRepository<SimulationRun, String> {
    List<SimulationRun> findTop20ByOrganizationIdOrderByCreatedAtDesc(String organizationId);
}
