CREATE TABLE organizations (
    id          VARCHAR(64) PRIMARY KEY,
    name        VARCHAR(120) NOT NULL,
    slug        VARCHAR(120) NOT NULL UNIQUE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
    id            VARCHAR(64) PRIMARY KEY,
    email         VARCHAR(255) NOT NULL UNIQUE,
    name          VARCHAR(120) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE organization_memberships (
    id              VARCHAR(64) PRIMARY KEY,
    user_id         VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    role            VARCHAR(32) NOT NULL CHECK (role IN ('ADMIN', 'WAREHOUSE_MANAGER', 'VIEWER')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_membership_user_org UNIQUE (user_id, organization_id)
);
CREATE INDEX idx_memberships_org ON organization_memberships (organization_id);

CREATE TABLE warehouses (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name            VARCHAR(120) NOT NULL,
    code            VARCHAR(32)  NOT NULL,
    location        VARCHAR(200) NOT NULL DEFAULT '',
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_warehouse_org_code UNIQUE (organization_id, code)
);
CREATE INDEX idx_warehouses_org ON warehouses (organization_id);

CREATE TABLE suppliers (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name            VARCHAR(120) NOT NULL,
    contact_name    VARCHAR(120) NOT NULL DEFAULT '',
    email           VARCHAR(255) NOT NULL DEFAULT '',
    phone           VARCHAR(40)  NOT NULL DEFAULT '',
    lead_time_days  INTEGER      NOT NULL DEFAULT 7,
    moq_default     INTEGER      NOT NULL DEFAULT 10,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_suppliers_org ON suppliers (organization_id);

CREATE TABLE products (
    id                        VARCHAR(64) PRIMARY KEY,
    organization_id           VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    sku_code                  VARCHAR(64)    NOT NULL,
    name                      VARCHAR(200)   NOT NULL,
    category                  VARCHAR(80)    NOT NULL DEFAULT 'General',
    unit_cost                 NUMERIC(12, 2) NOT NULL DEFAULT 0,
    selling_price             NUMERIC(12, 2) NOT NULL DEFAULT 0,
    supplier_id               VARCHAR(64)    REFERENCES suppliers(id) ON DELETE SET NULL,
    reorder_point_static      INTEGER        NOT NULL DEFAULT 10,
    dead_stock_days_threshold INTEGER        NOT NULL DEFAULT 60,
    has_expiry                BOOLEAN        NOT NULL DEFAULT FALSE,
    is_active                 BOOLEAN        NOT NULL DEFAULT TRUE,
    created_at                TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_product_org_sku UNIQUE (organization_id, sku_code)
);
CREATE INDEX idx_products_org_category ON products (organization_id, category);
CREATE INDEX idx_products_org_active ON products (organization_id, is_active);

CREATE TABLE inventory_batches (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    product_id      VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id    VARCHAR(64) NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    batch_number    VARCHAR(64) NOT NULL,
    expiry_date     TIMESTAMPTZ,
    received_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    remaining_qty   INTEGER     NOT NULL DEFAULT 0,
    CONSTRAINT uq_batch_org_prod_wh_num UNIQUE (organization_id, product_id, warehouse_id, batch_number)
);
CREATE INDEX idx_batches_org_prod_wh ON inventory_batches (organization_id, product_id, warehouse_id);
CREATE INDEX idx_batches_org_expiry ON inventory_batches (organization_id, expiry_date);

CREATE TABLE inventory_ledger (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    product_id      VARCHAR(64)  NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id    VARCHAR(64)  NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    batch_id        VARCHAR(64)  REFERENCES inventory_batches(id) ON DELETE SET NULL,
    type            VARCHAR(32)  NOT NULL CHECK (type IN ('STOCK_IN', 'SALE', 'TRANSFER_IN', 'TRANSFER_OUT', 'ADJUSTMENT', 'RETURN', 'DAMAGED')),
    quantity_delta  INTEGER      NOT NULL,
    reference_type  VARCHAR(40)  NOT NULL DEFAULT 'MANUAL',
    reference_id    VARCHAR(80)  NOT NULL DEFAULT '',
    notes           VARCHAR(500) NOT NULL DEFAULT '',
    created_by      VARCHAR(64)  REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_ledger_org_prod_wh ON inventory_ledger (organization_id, product_id, warehouse_id);
CREATE INDEX idx_ledger_org_created ON inventory_ledger (organization_id, created_at DESC);
CREATE INDEX idx_ledger_org_type ON inventory_ledger (organization_id, type);

CREATE TABLE inventory_balances (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    product_id      VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id    VARCHAR(64) NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    on_hand_qty     INTEGER     NOT NULL DEFAULT 0,
    reserved_qty    INTEGER     NOT NULL DEFAULT 0,
    available_qty   INTEGER     NOT NULL DEFAULT 0,
    last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_balance_org_prod_wh UNIQUE (organization_id, product_id, warehouse_id)
);
CREATE INDEX idx_balances_org_prod_wh ON inventory_balances (organization_id, product_id, warehouse_id);

CREATE TABLE alerts (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    product_id      VARCHAR(64)  NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id    VARCHAR(64)  REFERENCES warehouses(id) ON DELETE CASCADE,
    type            VARCHAR(32)  NOT NULL CHECK (type IN ('LOW_STOCK', 'EXPIRY_WARNING', 'DEAD_STOCK')),
    severity        VARCHAR(16)  NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    message         VARCHAR(500) NOT NULL,
    status          VARCHAR(24)  NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED')),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    resolved_at     TIMESTAMPTZ
);
CREATE INDEX idx_alerts_org_prod_wh ON alerts (organization_id, product_id, warehouse_id);
CREATE INDEX idx_alerts_org_created ON alerts (organization_id, created_at DESC);
CREATE INDEX idx_alerts_org_status ON alerts (organization_id, status);

CREATE TABLE api_keys (
    id              VARCHAR(64)  PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name            VARCHAR(100) NOT NULL,
    key_hash        VARCHAR(128) NOT NULL UNIQUE,
    prefix          VARCHAR(32)  NOT NULL,
    last_used_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    revoked_at      TIMESTAMPTZ
);
CREATE INDEX idx_api_keys_org ON api_keys (organization_id);
