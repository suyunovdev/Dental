#!/usr/bin/env bash
# F-2 — backup'dan tiklashni sinash (T-60).
# Shifrni ochadi, alohida bazaga (f2_restore_test) tiklaydi va production raqamlari bilan solishtiradi.
# Ishlatish: ./restore-test.sh /path/f2-db-2026-12-25_0300.dump.gpg
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/f2}"
COMPOSE=(docker compose --env-file "$APP_DIR/.env" -f "$APP_DIR/docker-compose.prod.yml" --project-directory "$APP_DIR")
RESTORE_DB="f2_restore_test"
BACKUP_FILE="${1:?Ishlatish: restore-test.sh <db.dump.gpg fayli>}"

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

echo "1) Shifrni ochish..."
gpg --batch --yes --quiet --decrypt --output "$WORK_DIR/db.dump" "$BACKUP_FILE"

echo "2) $RESTORE_DB bazasini noldan yaratish..."
"${COMPOSE[@]}" exec -T db psql -U f2 -d postgres -c "DROP DATABASE IF EXISTS $RESTORE_DB;"
"${COMPOSE[@]}" exec -T db psql -U f2 -d postgres -c "CREATE DATABASE $RESTORE_DB;"

echo "3) Tiklash..."
START="$(date +%s)"
"${COMPOSE[@]}" exec -T db pg_restore -U f2 -d "$RESTORE_DB" --no-owner --exit-on-error < "$WORK_DIR/db.dump"
END="$(date +%s)"
echo "Tiklash vaqti: $((END - START)) soniya"

echo "4) Solishtirish (production / tiklangan):"
SQL="SELECT (SELECT count(*) FROM \"Patient\") AS bemorlar, (SELECT count(*) FROM \"Payment\") AS tolovlar, (SELECT COALESCE(sum(\"amount\"), 0) FROM \"Payment\") AS summa;"
echo -n "production: "; "${COMPOSE[@]}" exec -T db psql -U f2 -d dental -tAc "$SQL"
echo -n "tiklangan:  "; "${COMPOSE[@]}" exec -T db psql -U f2 -d "$RESTORE_DB" -tAc "$SQL"

echo "5) Tozalash ($RESTORE_DB o'chiriladi)..."
"${COMPOSE[@]}" exec -T db psql -U f2 -d postgres -c "DROP DATABASE $RESTORE_DB;"
echo "Tayyor. Bu raqamlar va vaqtni docs/ops/production-runbook.md ga yozing."
