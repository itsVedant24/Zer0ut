ALTER TABLE products
    ADD COLUMN IF NOT EXISTS barcode VARCHAR(128);

CREATE INDEX IF NOT EXISTS idx_products_org_barcode ON products (organization_id, barcode);
