package io.zer0ut.backend.billing;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface CreditNoteItemRepository extends JpaRepository<CreditNoteItem, String> {
    List<CreditNoteItem> findByCreditNoteIdIn(List<String> creditNoteIds);
    List<CreditNoteItem> findByInvoiceItemIdIn(List<String> invoiceItemIds);
}
