#!/usr/bin/env bash
# F-2 — production deploy (T-60). Serverda /opt/f2/deploy.sh bo'lib turadi.
# Faqat BITTA SHA qabul qiladi: deploy kaliti authorized_keys da
#   command="/opt/f2/deploy.sh",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding
# bilan cheklangan. Shunda o'sha kalit bilan boshqa hech qanday buyruq ishlamaydi;
# sshd yuborilgan matnni SSH_ORIGINAL_COMMAND ga beradi.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/f2}"
mkdir -p "$APP_DIR/logs"
exec > >(tee -a "$APP_DIR/logs/deploy.log") 2>&1

SHA="${SSH_ORIGINAL_COMMAND:-}"
if [[ ! "$SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "XATO: SHA formati noto'g'ri (40 ta kichik hex bo'lishi kerak): '$SHA'"
  exit 1
fi

cd "$APP_DIR"
git fetch origin main
git cat-file -e "$SHA^{commit}" 2>/dev/null || { echo "XATO: SHA topilmadi: $SHA"; exit 1; }
git merge-base --is-ancestor "$SHA" origin/main || { echo "XATO: SHA origin/main tarixida yo'q: $SHA"; exit 1; }

PREV="$(git rev-parse HEAD)"
echo "Oldingi commit (rollback uchun): $PREV"
echo "$PREV" > "$APP_DIR/.last-deploy"

# Migratsiya (backend ishga tushganda prisma migrate deploy) qaytarib bo'lmaydigan bo'lmasin:
# checkout va build dan OLDIN backup olinadi. Backup xato bersa deploy to'xtaydi (set -e).
echo "Migratsiyadan oldin backup..."
bash "$APP_DIR/deploy/prod/backup.sh"

echo "Checkout $SHA va qurish..."
git checkout "$SHA"
GIT_SHA="$SHA" docker compose --env-file "$APP_DIR/.env" -f "$APP_DIR/docker-compose.prod.yml" \
  --project-directory "$APP_DIR" up -d --build

echo "Deploy tugadi: $SHA. Health tekshiruvi GitHub workflow'da (version == SHA bo'lishi shart)."
