CREATE TABLE invoices (
    id                   VARCHAR(64) PRIMARY KEY,
    organization_id      VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    warehouse_id         VARCHAR(64)    NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    invoice_number       VARCHAR(64)    NOT NULL,
    customer_name        VARCHAR(160)   NOT NULL DEFAULT 'Walk-in Customer',
    customer_email       VARCHAR(255)   NOT NULL DEFAULT '',
    customer_phone       VARCHAR(40)    NOT NULL DEFAULT '',
    subtotal_amount      NUMERIC(14, 2) NOT NULL DEFAULT 0,
    item_discount_total  NUMERIC(14, 2) NOT NULL DEFAULT 0,
    cart_discount_type   VARCHAR(16)    NOT NULL DEFAULT 'AMOUNT' CHECK (cart_discount_type IN ('AMOUNT', 'PERCENT')),
    cart_discount_value  NUMERIC(12, 2) NOT NULL DEFAULT 0,
    cart_discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    cart_tax_rate        NUMERIC(6, 2)  NOT NULL DEFAULT 0,
    tax_total            NUMERIC(14, 2) NOT NULL DEFAULT 0,
    grand_total          NUMERIC(14, 2) NOT NULL DEFAULT 0,
    status               VARCHAR(24)    NOT NULL DEFAULT 'PAID' CHECK (status IN ('PAID', 'CANCELLED')),
    email_sent_at        TIMESTAMPTZ,
    whatsapp_sent_at     TIMESTAMPTZ,
    created_by           VARCHAR(64)    REFERENCES users(id) ON DELETE SET NULL,
    created_at           TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_invoice_org_number UNIQUE (organization_id, invoice_number)
);
CREATE INDEX idx_invoices_org_created ON invoices (organization_id, created_at DESC);

CREATE TABLE invoice_items (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    invoice_id      VARCHAR(64)    NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    product_id      VARCHAR(64)    NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sku_code        VARCHAR(64)    NOT NULL,
    product_name    VARCHAR(200)   NOT NULL,
    quantity        INTEGER        NOT NULL,
    unit_price      NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_type   VARCHAR(16)    NOT NULL DEFAULT 'AMOUNT' CHECK (discount_type IN ('AMOUNT', 'PERCENT')),
    discount_value  NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    tax_rate        NUMERIC(6, 2)  NOT NULL DEFAULT 0,
    tax_amount      NUMERIC(14, 2) NOT NULL DEFAULT 0,
    line_total      NUMERIC(14, 2) NOT NULL DEFAULT 0
);
CREATE INDEX idx_invoice_items_invoice ON invoice_items (invoice_id);
CREATE INDEX idx_invoice_items_org_prod ON invoice_items (organization_id, product_id);
