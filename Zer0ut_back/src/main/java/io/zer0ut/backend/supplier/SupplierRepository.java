package io.zer0ut.backend.supplier;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface SupplierRepository extends JpaRepository<Supplier, String> {
    List<Supplier> findAllByOrganizationIdOrderByNameAsc(String organizationId);
    Optional<Supplier> findByIdAndOrganizationId(String id, String organizationId);
    Optional<Supplier> findByOrganizationIdAndNameIgnoreCase(String organizationId, String name);
}
