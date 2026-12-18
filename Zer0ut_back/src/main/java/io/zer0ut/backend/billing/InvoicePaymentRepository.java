package io.zer0ut.backend.billing;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface InvoicePaymentRepository extends JpaRepository<InvoicePayment, String> {
    List<InvoicePayment> findByInvoiceIdIn(List<String> invoiceIds);
}
