ALTER TABLE api_keys
    ADD COLUMN IF NOT EXISTS scopes VARCHAR(500) NOT NULL DEFAULT 'inventory:read,inventory:write,ledger:write,forecasts:read,pos:write,analytics:read,audit:read',
    ADD COLUMN IF NOT EXISTS rate_limit_per_min INTEGER NOT NULL DEFAULT 120;

ALTER TABLE connectors DROP CONSTRAINT IF EXISTS connectors_type_check;
ALTER TABLE connectors
    ADD CONSTRAINT connectors_type_check CHECK (type IN ('SHOPIFY', 'WOOCOMMERCE', 'TALLY', 'ZOHO', 'SAP', 'NETSUITE', 'POS_WEBHOOK')),
    ADD COLUMN IF NOT EXISTS mapping_json TEXT NOT NULL DEFAULT '{}';

CREATE TABLE rebalancing_recommendations (
    id                      VARCHAR(64) PRIMARY KEY,
    organization_id         VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    product_id              VARCHAR(64)    NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    source_warehouse_id     VARCHAR(64)    NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    target_warehouse_id     VARCHAR(64)    NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    recommended_qty         INTEGER        NOT NULL,
    estimated_transfer_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    transit_days            INTEGER        NOT NULL DEFAULT 2,
    reason                  VARCHAR(300)   NOT NULL DEFAULT '',
    status                  VARCHAR(24)    NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'EXECUTED', 'DISMISSED')),
    created_at              TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    executed_at             TIMESTAMPTZ
);
CREATE INDEX idx_rebalance_org_status ON rebalancing_recommendations (organization_id, status);

CREATE TABLE simulation_runs (
    id                        VARCHAR(64) PRIMARY KEY,
    organization_id           VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name                      VARCHAR(150)   NOT NULL,
    lead_time_delta_days      INTEGER        NOT NULL DEFAULT 0,
    demand_multiplier         NUMERIC(6, 2)  NOT NULL DEFAULT 1.00,
    service_level_override    NUMERIC(4, 2),
    affected_skus_count       INTEGER        NOT NULL DEFAULT 0,
    projected_stockout_value  NUMERIC(14, 2) NOT NULL DEFAULT 0,
    working_capital_delta     NUMERIC(14, 2) NOT NULL DEFAULT 0,
    result_json               TEXT           NOT NULL DEFAULT '[]',
    created_by                VARCHAR(64)    REFERENCES users(id) ON DELETE SET NULL,
    created_at                TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_simulation_org ON simulation_runs (organization_id, created_at DESC);

CREATE TABLE sku_analytics_snapshots (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)    NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    product_id      VARCHAR(64)    NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id    VARCHAR(64)    NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    period_days     INTEGER        NOT NULL DEFAULT 90,
    gmroi           NUMERIC(8, 2)  NOT NULL DEFAULT 0,
    turnover_ratio  NUMERIC(8, 2)  NOT NULL DEFAULT 0,
    dio_days        NUMERIC(8, 2)  NOT NULL DEFAULT 0,
    carrying_cost   NUMERIC(12, 2) NOT NULL DEFAULT 0,
    abc_class       VARCHAR(1)     NOT NULL CHECK (abc_class IN ('A', 'B', 'C')),
    xyz_class       VARCHAR(1)     NOT NULL CHECK (xyz_class IN ('X', 'Y', 'Z')),
    demand_cv       NUMERIC(6, 2)  NOT NULL DEFAULT 0,
    calculated_at   TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_analytics_org ON sku_analytics_snapshots (organization_id, calculated_at DESC);

CREATE TABLE sso_configs (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
    provider        VARCHAR(16)  NOT NULL CHECK (provider IN ('SAML', 'OIDC')),
    domain          VARCHAR(120) NOT NULL DEFAULT '',
    issuer_url      VARCHAR(500) NOT NULL DEFAULT '',
    client_id       VARCHAR(200) NOT NULL DEFAULT '',
    metadata_url    VARCHAR(500) NOT NULL DEFAULT '',
    enabled         BOOLEAN      NOT NULL DEFAULT FALSE,
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE compliance_audit_logs (
    id              VARCHAR(64) PRIMARY KEY,
    organization_id VARCHAR(64)  NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    actor_id        VARCHAR(64),
    actor_email     VARCHAR(255) NOT NULL DEFAULT 'system',
    action          VARCHAR(80)  NOT NULL,
    resource_type   VARCHAR(64)  NOT NULL,
    resource_id     VARCHAR(64)  NOT NULL DEFAULT '',
    details_json    TEXT         NOT NULL DEFAULT '{}',
    checksum_sha256 VARCHAR(64)  NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_org_created ON compliance_audit_logs (organization_id, created_at DESC);
