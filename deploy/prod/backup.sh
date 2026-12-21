#!/usr/bin/env bash
# F-2 — kunlik backup (T-60). Har kuni 03:00 (Toshkent) da cron ishga tushiradi.
# 1) baza (pg_dump -Fc)  2) uploads arxivi  3) gpg bilan shifrlash (ochiq kalit bilan)
# 4) serverdan tashqariga rclone orqali  5) eski nusxalarni tozalash  6) xatoda Telegram xabar
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/f2}"
ENV_FILE="${ENV_FILE:-$APP_DIR/backup.env}"
WORK_DIR="${WORK_DIR:-/var/tmp/f2-backup}"
KEEP_DAYS=14    # kunlik nusxa necha kun saqlanadi
KEEP_WEEKS=28   # haftalik nusxa necha kun (4 hafta) saqlanadi
COMPOSE=(docker compose --env-file "$APP_DIR/.env" -f "$APP_DIR/docker-compose.prod.yml" --project-directory "$APP_DIR")

# backup.env ichida: GPG_RECIPIENT, RCLONE_REMOTE, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
# shellcheck disable=SC1090
source "$ENV_FILE"

STAMP="$(date +%Y-%m-%d_%H%M)"

notify() {
  curl -fsS -o /dev/null "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
    --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
    --data-urlencode "text=$1" || true
}
on_error() {
  notify "F-2 backup XATO ($STAMP). Serverda: tail -n 50 /opt/f2/logs/backup.log"
}
trap on_error ERR

# Eski shifrlanmagan fayllar diskda qolmasin
rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR"
chmod 700 "$WORK_DIR"

# 1. Baza
"${COMPOSE[@]}" exec -T db pg_dump -U f2 -d dental -Fc > "$WORK_DIR/db.dump"

# 2. Uploads (bemor fayllari) — backend konteyneridagi /data/uploads dan arxiv
"${COMPOSE[@]}" exec -T backend tar -czf - -C /data/uploads . > "$WORK_DIR/uploads.tar.gz"

# 3. Shifrlash: serverda faqat OCHIQ kalit bor, shifrni ochish kaliti Ilyos/QA da
gpg --batch --yes --quiet --trust-model always --encrypt --recipient "$GPG_RECIPIENT" \
  --output "$WORK_DIR/f2-db-$STAMP.dump.gpg" "$WORK_DIR/db.dump"
gpg --batch --yes --quiet --trust-model always --encrypt --recipient "$GPG_RECIPIENT" \
  --output "$WORK_DIR/f2-uploads-$STAMP.tar.gz.gpg" "$WORK_DIR/uploads.tar.gz"
rm -f "$WORK_DIR/db.dump" "$WORK_DIR/uploads.tar.gz"

# 4. Serverdan tashqariga (boshqa O'zbekiston serveri). RCLONE_REMOTE misol: f2backup:f2
rclone copy --no-traverse "$WORK_DIR" "$RCLONE_REMOTE/daily/$STAMP/"

# Yakshanba kunlari qo'shimcha haftalik nusxa
if [ "$(date +%u)" = "7" ]; then
  rclone copy --no-traverse "$WORK_DIR" "$RCLONE_REMOTE/weekly/$STAMP/"
fi

# 5. Eskilarini tozalash: kunlik 14 kun, haftalik 28 kun
rclone delete "$RCLONE_REMOTE/daily" --min-age "${KEEP_DAYS}d"
rclone delete "$RCLONE_REMOTE/weekly" --min-age "${KEEP_WEEKS}d"
rclone rmdirs "$RCLONE_REMOTE/daily" --leave-root || true
rclone rmdirs "$RCLONE_REMOTE/weekly" --leave-root || true

rm -rf "$WORK_DIR"

# Muvaffaqiyatda ham qisqa xabar: cron umuman ishlamay qolsa xabar kelmay qoladi — shundan bilinadi.
notify "F-2 backup OK ($STAMP)"
# Ixtiyoriy: UptimeRobot heartbeat (backup.env da HEARTBEAT_URL bo'lsa)
if [ -n "${HEARTBEAT_URL:-}" ]; then
  curl -fsS -o /dev/null --max-time 10 "$HEARTBEAT_URL" || true
fi

echo "$(date '+%F %T') OK — f2-db-$STAMP.dump.gpg, f2-uploads-$STAMP.tar.gz.gpg"
