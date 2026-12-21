#!/usr/bin/env bash
# F-2 — backup'dan tiklashni sinash (T-60).
# MUHIM: bu skript production serverda EMAS, backup shaxsiy kaliti bor alohida mashinada ishlaydi
# (serverda faqat ochiq kalit bor, shifrni ochib bo'lmaydi).
# Production'ga tegmaydi: vaqtinchalik postgres:17 konteyneri ochiladi, unga tiklanadi va o'chiriladi.
# Talab: bash, docker, gpg, tar.
#
# Ishlatish:
#   ./restore-test.sh /path/f2-db-2026-12-25_0300.dump.gpg /path/f2-uploads-2026-12-25_0300.tar.gz.gpg
# Production raqamlari bilan solishtirish (ixtiyoriy):
#   PROD_PATIENTS=120 PROD_PAYMENTS=340 PROD_SUM=52000000 PROD_UPLOADS=810 ./restore-test.sh <db.gpg> <uploads.gpg>
# Ochilgan uploads fayllarini ko'rish uchun: KEEP_WORK=1 ... (papka yo'li chop etiladi, o'zingiz o'chirasiz)
set -euo pipefail

BACKUP_DB="${1:?Ishlatish: restore-test.sh <db.dump.gpg> <uploads.tar.gz.gpg>}"
BACKUP_UPLOADS="${2:?Ishlatish: restore-test.sh <db.dump.gpg> <uploads.tar.gz.gpg>}"
RESTORE_DB="f2_restore_test"
PG_IMAGE="postgres:17"
CONTAINER="f2-restore-test-$$"

WORK_DIR="$(mktemp -d)"
cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  if [ "${KEEP_WORK:-0}" = "1" ]; then echo "Ochilgan fayllar: $WORK_DIR"; else rm -rf "$WORK_DIR"; fi
}
trap cleanup EXIT

echo "1) Shifrni ochish (shaxsiy kalit shu mashinada)..."
gpg --batch --yes --quiet --decrypt --output "$WORK_DIR/db.dump" "$BACKUP_DB"
gpg --batch --yes --quiet --decrypt --output "$WORK_DIR/uploads.tar.gz" "$BACKUP_UPLOADS"

echo "2) Vaqtinchalik $PG_IMAGE konteyneri..."
docker run -d --name "$CONTAINER" \
  -e POSTGRES_USER=f2 -e POSTGRES_PASSWORD=restore_test -e POSTGRES_DB=postgres \
  "$PG_IMAGE" >/dev/null
for _ in $(seq 1 30); do
  docker exec "$CONTAINER" pg_isready -U f2 -d postgres >/dev/null 2>&1 && break
  sleep 1
done
docker exec "$CONTAINER" psql -U f2 -d postgres -q -c "CREATE DATABASE $RESTORE_DB;"

echo "3) Tiklash..."
START="$(date +%s)"
docker exec -i "$CONTAINER" pg_restore -U f2 -d "$RESTORE_DB" --no-owner --exit-on-error < "$WORK_DIR/db.dump"
END="$(date +%s)"
echo "Tiklash vaqti: $((END - START)) soniya"

echo "4) Baza raqamlari (tiklangan):"
SQL="SELECT (SELECT count(*) FROM \"Patient\"), (SELECT count(*) FROM \"Payment\"), (SELECT COALESCE(sum(\"amount\"), 0) FROM \"Payment\");"
ROWS="$(docker exec "$CONTAINER" psql -U f2 -d "$RESTORE_DB" -tA -F'|' -c "$SQL")"
IFS='|' read -r R_PATIENTS R_PAYMENTS R_SUM <<< "$ROWS"
echo "bemorlar=$R_PATIENTS  to'lovlar=$R_PAYMENTS  summa=$R_SUM"

echo "5) Uploads arxivi:"
mkdir -p "$WORK_DIR/uploads"
tar -xzf "$WORK_DIR/uploads.tar.gz" -C "$WORK_DIR/uploads"
R_UPLOADS="$(find "$WORK_DIR/uploads" -type f | wc -l | tr -d ' ')"
echo "uploads fayllar=$R_UPLOADS"

echo "6) Solishtirish (production / tiklangan):"
MISMATCH=0
check() { # nom, prod, test
  [ -z "$2" ] && return 0
  echo "$1: prod=$2  test=$3"
  [ "$2" = "$3" ] || MISMATCH=1
}
check "bemorlar" "${PROD_PATIENTS:-}" "$R_PATIENTS"
check "to'lovlar" "${PROD_PAYMENTS:-}" "$R_PAYMENTS"
check "summa" "${PROD_SUM:-}" "$R_SUM"
check "uploads" "${PROD_UPLOADS:-}" "$R_UPLOADS"
if [ -z "${PROD_PATIENTS:-}${PROD_PAYMENTS:-}${PROD_SUM:-}${PROD_UPLOADS:-}" ]; then
  echo "Prod raqamlari berilmadi (runbook 7-bo'limdagi bir qatorli buyruq bilan olinadi) — qo'lda solishtiring."
elif [ "$MISMATCH" = "0" ]; then
  echo "MOS KELDI"
else
  echo "FARQ BOR — backup qachon olinganini va prod'da keyin nima o'zgarganini tekshiring."
fi
echo "Tayyor. Raqamlar va vaqtni docs/ops/production-runbook.md 7-bo'lim jadvaliga yozing."
