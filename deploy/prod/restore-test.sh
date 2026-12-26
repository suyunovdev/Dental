#!/usr/bin/env bash
# F-2 — backup'dan tiklashni sinash (T-60).
# Serverdagi backup'lar HOZIRCHA SHIFRLANMAGAN (.dump va .tar.gz) — shuning uchun sinov production
# serverning O'ZIDA, vaqtinchalik postgres:17 konteynerida o'tkaziladi (bemor ma'lumoti serverdan chiqmaydi).
# Fayl .gpg bilan tugasa — skript shifrni ochadi; u holda shaxsiy kaliti bor mashinada ishlatiladi.
# Production'ga tegmaydi: vaqtinchalik postgres:17 konteyneri ochiladi, unga tiklanadi va o'chiriladi.
# Talab: bash, docker, tar (gpg — faqat .gpg fayl uchun).
#
# Ishlatish (serverda):
#   bash restore-test.sh /var/backups/f2-zyron/db_YYYYMMDD_030001_daily.dump /var/backups/f2-zyron/uploads_YYYYMMDD_030001_daily.tar.gz
# Production raqamlari bilan solishtirish (ixtiyoriy):
#   PROD_PATIENTS=120 PROD_PAYMENTS=340 PROD_SUM=52000000 PROD_UPLOADS=810 bash restore-test.sh <db> <uploads>
# Ochilgan uploads fayllarini ko'rish uchun: KEEP_WORK=1 ... (papka yo'li chop etiladi, o'zingiz o'chirasiz)
set -euo pipefail
# Qaysi papkadan ishga tushirilsa ham bir xil ishlashi uchun ildiz papkaga o'tamiz (backup.sh dagi kabi):
# admin papkasidan ishga tushirilsa 5-qadamdagi find boshqa papkalarga tiqilib "Permission denied" beradi
cd /

BACKUP_DB="${1:?Ishlatish: restore-test.sh <db.dump[.gpg]> <uploads.tar.gz[.gpg]>}"
BACKUP_UPLOADS="${2:?Ishlatish: restore-test.sh <db.dump[.gpg]> <uploads.tar.gz[.gpg]>}"
# cd / dan keyin nisbiy yo'l ishlamaydi (cp: cannot stat) — ikkala argument ham to'liq yo'l bo'lishi kerak
for f in "$BACKUP_DB" "$BACKUP_UPLOADS"; do
  case "$f" in
    /*) ;;
    *) echo "XATO: yo'l to'liq bo'lishi kerak (/ bilan boshlanishi shart): $f" >&2
       echo "   To'g'ri misol: /var/backups/f2-zyron/$(basename "$f")" >&2
       exit 2 ;;
  esac
done
RESTORE_DB="f2_restore_test"
PG_IMAGE="postgres:17"
CONTAINER="f2-restore-test-$$"

WORK_DIR="$(mktemp -d)"
cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  if [ "${KEEP_WORK:-0}" = "1" ]; then echo "Ochilgan fayllar: $WORK_DIR"; else rm -rf "$WORK_DIR"; fi
}
trap cleanup EXIT

unpack() { # kirish fayl, chiqish fayl
  if [ "${1%.gpg}" != "$1" ]; then
    echo "   shifrlangan (.gpg) — gpg bilan ochilmoqda: $(basename "$1")"
    gpg --batch --yes --quiet --decrypt --output "$2" "$1"
  else
    echo "   shifrlanmagan — gpg o'tkazib yuborildi: $(basename "$1")"
    cp "$1" "$2"
  fi
}

echo "1) Backup fayllarini tayyorlash..."
unpack "$BACKUP_DB" "$WORK_DIR/db.dump"
unpack "$BACKUP_UPLOADS" "$WORK_DIR/uploads.tar.gz"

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
