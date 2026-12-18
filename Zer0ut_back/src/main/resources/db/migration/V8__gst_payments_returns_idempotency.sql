ALTER TABLE products
    ADD COLUMN IF NOT EXISTS hsn_code VARCHAR(32) NOT NULL DEFAULT '';

ALTER TABLE invoices
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128),
    ADD COLUMN IF NOT EXISTS gst_type VARCHAR(16) NOT NULL DEFAULT 'INTRA_STATE',
    ADD COLUMN IF NOT EXISTS cgst_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS sgst_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS igst_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS balance_due NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS payment_state VARCHAR(24) NOT NULL DEFAULT 'PAID',
    ADD COLUMN IF NOT EXISTS email_delivery_status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    ADD COLUMN IF NOT EXISTS whatsapp_delivery_status VARCHAR(16) NOT NULL DEFAULT 'PENDING';

CREATE UNIQUE INDEX IF NOT EXISTS uq_invoice_org_idempotency
    ON invoices (organization_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

UPDATE invoices
SET paid_amount = grand_total,
    balance_due = 0,
    payment_state = 'PAID',
    cgst_total = ROUND(tax_total / 2.0, 2),
    sgst_total = tax_total - ROUND(tax_total / 2.0, 2),
    email_delivery_status = CASE WHEN email_sent_at IS NOT NULL THEN 'SENT' ELSE 'PENDING' END,
    whatsapp_delivery_status = CASE WHEN whatsapp_sent_at IS NOT NULL THEN 'SENT' ELSE 'PENDING' END;

ALTER TABLE invoice_items
    ADD COLUMN IF NOT EXISTS hsn_code VARCHAR(32) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS batch_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS batch_number VARCHAR(64) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS cgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS sgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS igst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS invoice_payments (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    invoice_id      VARCHAR(64)    NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    tender_method   VARCHAR(24)    NOT NULL,
    amount          NUMERIC(14, 2) NOT NULL,
    reference_note  VARCHAR(160)   NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_invoice_payments_invoice ON invoice_payments (invoice_id);

CREATE TABLE IF NOT EXISTS credit_notes (
    id                  VARCHAR(64) PRIMARY KEY,
    organization_id     VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    invoice_id          VARCHAR(64)    NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    credit_note_number  VARCHAR(64)    NOT NULL,
    reason              VARCHAR(255)   NOT NULL DEFAULT '',
    total_refund_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    created_by          VARCHAR(64)    REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_credit_note_org_number UNIQUE (organization_id, credit_note_number)
);
CREATE INDEX IF NOT EXISTS idx_credit_notes_invoice ON credit_notes (invoice_id);

CREATE TABLE IF NOT EXISTS credit_note_items (
    id               VARCHAR(64) PRIMARY KEY,
    organization_id  VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    credit_note_id   VARCHAR(64)    NOT NULL REFERENCES credit_notes(id) ON DELETE CASCADE,
    invoice_item_id  VARCHAR(64)    NOT NULL REFERENCES invoice_items(id) ON DELETE RESTRICT,
    product_id       VARCHAR(64)    NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sku_code         VARCHAR(64)    NOT NULL,
    product_name     VARCHAR(200)   NOT NULL,
    quantity_decimal NUMERIC(12, 3) NOT NULL DEFAULT 1.000,
    unit_label       VARCHAR(16)    NOT NULL DEFAULT 'unit',
    refund_amount    NUMERIC(14, 2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_credit_note_items_cn ON credit_note_items (credit_note_id);
