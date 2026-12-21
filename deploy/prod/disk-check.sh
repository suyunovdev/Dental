#!/usr/bin/env bash
# F-2 — disk to'lganini tekshirish (T-60). Cron: har soatda. 80% dan oshsa Telegramga xabar.
set -euo pipefail

ENV_FILE="${ENV_FILE:-/opt/f2/backup.env}"
LIMIT="${LIMIT:-80}"

# shellcheck disable=SC1090
source "$ENV_FILE"

USE="$(df -P / | awk 'NR==2 { gsub("%", "", $5); print $5 }')"
if [ "$USE" -ge "$LIMIT" ]; then
  curl -fsS -o /dev/null "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
    --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
    --data-urlencode "text=OGOHLANTIRISH: F-2 production serverida disk ${USE}% to'ldi (limit ${LIMIT}%). df -h bilan tekshiring."
fi
