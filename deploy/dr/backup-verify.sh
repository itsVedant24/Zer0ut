#!/usr/bin/env bash
set -euo pipefail

DB_URL="${DATABASE_URL:-postgresql://127.0.0.1:5432/zer0ut}"
BACKUP_FILE="/tmp/zer0ut_dr_backup_$(date +%Y%m%d_%H%M%S).dump"
VERIFY_DB="zer0ut_dr_verify"

echo "[DR] Taking logical PostgreSQL backup -> ${BACKUP_FILE}"
pg_dump --format=custom --file="${BACKUP_FILE}" "${DB_URL}"

echo "[DR] Verifying backup integrity into temporary DB ${VERIFY_DB}"
dropdb --if-exists "${VERIFY_DB}"
createdb "${VERIFY_DB}"
pg_restore --dbname="${VERIFY_DB}" --no-owner "${BACKUP_FILE}"

ROW_CHECK=$(psql -d "${VERIFY_DB}" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")
echo "[DR] Verified ${ROW_CHECK} public tables restored cleanly."

dropdb --if-exists "${VERIFY_DB}"
rm -f "${BACKUP_FILE}"
echo "[DR] Drill completed successfully."
