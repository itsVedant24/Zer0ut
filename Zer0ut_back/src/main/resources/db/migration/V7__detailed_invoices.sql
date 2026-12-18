ALTER TABLE invoices
    ADD COLUMN IF NOT EXISTS organization_name VARCHAR(160) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS warehouse_name VARCHAR(160) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS total_discount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS taxable_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS delivery_status VARCHAR(24) NOT NULL DEFAULT 'NOT_SENT',
    ADD COLUMN IF NOT EXISTS issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE invoices
    ALTER COLUMN customer_name SET DEFAULT 'Walk-in';

UPDATE invoices
SET total_discount = COALESCE(item_discount_total, 0) + COALESCE(cart_discount_amount, 0),
    taxable_amount = GREATEST(0, COALESCE(subtotal_amount, 0) - COALESCE(item_discount_total, 0) - COALESCE(cart_discount_amount, 0)),
    issued_at = COALESCE(created_at, NOW()),
    delivery_status = CASE
        WHEN email_sent_at IS NOT NULL AND whatsapp_sent_at IS NOT NULL THEN 'SENT_BOTH'
        WHEN email_sent_at IS NOT NULL THEN 'EMAIL_SENT'
        WHEN whatsapp_sent_at IS NOT NULL THEN 'WHATSAPP_SENT'
        ELSE 'NOT_SENT'
    END;

ALTER TABLE invoice_items
    ADD COLUMN IF NOT EXISTS unit_label VARCHAR(16) NOT NULL DEFAULT 'unit',
    ADD COLUMN IF NOT EXISTS line_gross NUMERIC(14, 2) NOT NULL DEFAULT 0;

UPDATE invoice_items
SET unit_label = CASE WHEN UPPER(unit_mode) = 'KG' THEN 'kg' ELSE 'unit' END,
    line_gross = ROUND(COALESCE(unit_price, 0) * COALESCE(quantity_decimal, quantity), 2);
