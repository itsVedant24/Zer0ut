package io.zer0ut.backend.billing;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface CreditNoteRepository extends JpaRepository<CreditNote, String> {
    List<CreditNote> findByInvoiceIdInOrderByCreatedAtDesc(List<String> invoiceIds);
    long countByOrganizationId(String organizationId);
}
