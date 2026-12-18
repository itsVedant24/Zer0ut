package io.zer0ut.backend.forecast;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ForecastRunRepository extends JpaRepository<ForecastRun, String> {
    List<ForecastRun> findTop10ByOrganizationIdOrderByStartedAtDesc(String organizationId);
    Optional<ForecastRun> findFirstByOrganizationIdAndStatusOrderByStartedAtDesc(String organizationId, ForecastRun.Status status);
}
