ALTER TABLE products
    ADD COLUMN IF NOT EXISTS case_pack_qty INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS service_level_target NUMERIC(4, 2) NOT NULL DEFAULT 0.95;

CREATE TABLE forecast_runs (
    id             VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    status         VARCHAR(24)  NOT NULL CHECK (status IN ('RUNNING', 'COMPLETED', 'FAILED')),
    model_version  VARCHAR(64)  NOT NULL DEFAULT 'zer0ut-seasonal-v1',
    horizon_days   INTEGER      NOT NULL DEFAULT 14,
    mape           NUMERIC(6, 2),
    wape           NUMERIC(6, 2),
    triggered_by   VARCHAR(64),
    started_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    completed_at   TIMESTAMPTZ,
    error_message  VARCHAR(500)
);
CREATE INDEX idx_forecast_runs_org ON forecast_runs (organization_id, started_at DESC);

CREATE TABLE sku_forecasts (
    id                    VARCHAR(64) PRIMARY KEY,
    organization_id       VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    run_id                VARCHAR(64)    NOT NULL REFERENCES forecast_runs(id) ON DELETE CASCADE,
    product_id            VARCHAR(64)    NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id          VARCHAR(64)    NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    forecast_date         DATE           NOT NULL,
    worst_case_qty        NUMERIC(12, 2) NOT NULL DEFAULT 0,
    expected_qty          NUMERIC(12, 2) NOT NULL DEFAULT 0,
    best_case_qty         NUMERIC(12, 2) NOT NULL DEFAULT 0,
    actual_qty            NUMERIC(12, 2),
    dynamic_reorder_point INTEGER        NOT NULL DEFAULT 0,
    safety_stock_qty      INTEGER        NOT NULL DEFAULT 0,
    lead_time_mean_days   NUMERIC(6, 2)  NOT NULL DEFAULT 7.0,
    lead_time_std_days    NUMERIC(6, 2)  NOT NULL DEFAULT 0.0,
    created_at            TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_sku_forecasts_org_prod_wh ON sku_forecasts (organization_id, product_id, warehouse_id);
CREATE INDEX idx_sku_forecasts_org_date ON sku_forecasts (organization_id, forecast_date DESC);

CREATE TABLE purchase_orders (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    supplier_id     VARCHAR(64)    NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    po_number       VARCHAR(64)    NOT NULL,
    status          VARCHAR(32)    NOT NULL CHECK (status IN ('DRAFT', 'APPROVED', 'SENT_TO_SUPPLIER', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED')),
    total_amount    NUMERIC(14, 2) NOT NULL DEFAULT 0,
    notes           VARCHAR(500)   NOT NULL DEFAULT '',
    approved_by     VARCHAR(64)    REFERENCES users(id) ON DELETE SET NULL,
    approved_at     TIMESTAMPTZ,
    sent_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_po_org_number UNIQUE (organization_id, po_number)
);
CREATE INDEX idx_po_org_status ON purchase_orders (organization_id, status);

CREATE TABLE purchase_order_items (
    id                VARCHAR(64) PRIMARY KEY,
    organization_id   VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    purchase_order_id VARCHAR(64)    NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id        VARCHAR(64)    NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    warehouse_id      VARCHAR(64)    NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    requested_qty     INTEGER        NOT NULL,
    moq_applied       INTEGER        NOT NULL DEFAULT 1,
    case_pack_applied INTEGER        NOT NULL DEFAULT 1,
    ordered_qty       INTEGER        NOT NULL,
    received_qty      INTEGER        NOT NULL DEFAULT 0,
    unit_cost         NUMERIC(12, 2) NOT NULL DEFAULT 0,
    adjustment_reason VARCHAR(255)   NOT NULL DEFAULT ''
);
CREATE INDEX idx_po_items_po ON purchase_order_items (purchase_order_id);

CREATE TABLE connectors (
    id                    VARCHAR(64) PRIMARY KEY,
    organization_id       VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    type                  VARCHAR(32)  NOT NULL CHECK (type IN ('SHOPIFY', 'WOOCOMMERCE', 'TALLY', 'ZOHO', 'POS_WEBHOOK')),
    name                  VARCHAR(120) NOT NULL,
    status                VARCHAR(24)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'ERROR')),
    config_json           TEXT         NOT NULL DEFAULT '{}',
    encrypted_credentials TEXT         NOT NULL DEFAULT '',
    last_sync_at          TIMESTAMPTZ,
    last_sync_status      VARCHAR(64),
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_connectors_org ON connectors (organization_id);

CREATE TABLE alert_routing_rules (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    channel         VARCHAR(24)  NOT NULL CHECK (channel IN ('EMAIL', 'SLACK', 'WHATSAPP', 'SMS')),
    target          VARCHAR(255) NOT NULL,
    enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
    min_severity    VARCHAR(16)  NOT NULL DEFAULT 'WARNING' CHECK (min_severity IN ('INFO', 'WARNING', 'CRITICAL')),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_alert_routing_org ON alert_routing_rules (organization_id);

CREATE TABLE dlq_events (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    job_type        VARCHAR(48)  NOT NULL,
    payload_json    TEXT         NOT NULL,
    error_message   VARCHAR(500) NOT NULL,
    retry_count     INTEGER      NOT NULL DEFAULT 0,
    max_retries     INTEGER      NOT NULL DEFAULT 3,
    status          VARCHAR(24)  NOT NULL DEFAULT 'PENDING_RETRY' CHECK (status IN ('PENDING_RETRY', 'DEAD_LETTER', 'REPLAYED', 'DISCARDED')),
    next_retry_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    resolved_at     TIMESTAMPTZ
);
CREATE INDEX idx_dlq_org_status ON dlq_events (organization_id, status);
