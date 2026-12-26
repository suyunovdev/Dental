#!/usr/bin/env bash
# F-2 — disk to'lganini tekshirish (T-60). Cron: har soatda. 80% dan oshsa Telegramga xabar.
# Server boshqa loyihalar bilan UMUMIY — foiz butun disk uchun hisoblanadi (df -P /).
# Serverdagi joyi: /opt/f2/zyron/disk-check.sh
set -euo pipefail
# Qaysi papkadan ishga tushirilsa ham bir xil ishlashi uchun ildiz papkaga o'tamiz (backup.sh dagi kabi)
cd /

ENV_FILE="${ENV_FILE:-/opt/f2/zyron/backup.env}"
LIMIT="${LIMIT:-80}"

# shellcheck disable=SC1090
source "$ENV_FILE"
# backup.env dagi nomlar BOT_TOKEN / CHAT_ID; uzun nomlar ham qabul qilinadi (zaxira nom)
TELEGRAM_BOT_TOKEN="${TELEGRAM_BOT_TOKEN:-${BOT_TOKEN:-}}"
TELEGRAM_CHAT_ID="${TELEGRAM_CHAT_ID:-${CHAT_ID:-}}"
if [ -z "$TELEGRAM_BOT_TOKEN" ] || [ -z "$TELEGRAM_CHAT_ID" ]; then
  echo "XATO: $ENV_FILE da BOT_TOKEN yoki CHAT_ID topilmadi" >&2
  exit 1
fi

# Foizni ustun raqami bilan emas, "%" belgisi bo'yicha olamiz (fayl tizimi nomida bo'sh joy bo'lsa ustunlar siljiydi)
USE="$(df -P / | awk 'NR==2 { for (i=1; i<=NF; i++) if ($i ~ /%$/) { gsub("%", "", $i); print $i } }')"
if [ "$USE" -ge "$LIMIT" ]; then
  curl -fsS -o /dev/null "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
    --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
    --data-urlencode "text=OGOHLANTIRISH: F-2 production serverida disk ${USE}% to'ldi (limit ${LIMIT}%). df -h bilan tekshiring."
fi
