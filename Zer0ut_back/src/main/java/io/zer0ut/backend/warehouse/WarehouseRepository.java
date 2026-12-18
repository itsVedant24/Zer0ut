package io.zer0ut.backend.warehouse;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface WarehouseRepository extends JpaRepository<Warehouse, String> {
    List<Warehouse> findAllByOrganizationIdOrderByCreatedAtAsc(String organizationId);
    List<Warehouse> findAllByOrganizationIdAndActiveTrueOrderByCreatedAtAsc(String organizationId);
    Optional<Warehouse> findByIdAndOrganizationId(String id, String organizationId);
    Optional<Warehouse> findByOrganizationIdAndCodeIgnoreCase(String organizationId, String code);
    boolean existsByOrganizationIdAndCodeIgnoreCase(String organizationId, String code);
}
