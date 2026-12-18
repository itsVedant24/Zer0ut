# zer0ut Disaster Recovery (DR) Runbook

## Recovery Objectives
- **RPO (Recovery Point Objective):** <= 5 minutes (PostgreSQL WAL archiving / continuous PITR)
- **RTO (Recovery Time Objective):** <= 30 minutes

## Health & Readiness Probes
- **Backend:** `GET /actuator/health` (Flyway migrations + PostgreSQL pool check)
- **Forecast Service:** `GET /health`

## Quarterly DR Drill Procedure
1. Execute `deploy/dr/backup-verify.sh` against a non-production restore database.
2. Verify `flyway_schema_history` matches latest `V3__phase3_enterprise.sql`.
3. Confirm ledger balance invariant (`SUM(quantity_delta)` per `(organization_id, product_id, warehouse_id)` matches `inventory_balances.on_hand_qty`).
