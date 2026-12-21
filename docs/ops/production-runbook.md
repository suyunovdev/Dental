# F-2 Production Runbook (T-60)

Production serveri, domen, SSL, backup, tiklash, monitoring va rollback bo'yicha qo'llanma.
Staging haqida: [`runbook.md`](runbook.md).

> **Holat (21.12.2026):** Server tomonini Ilyos tayyorlaydi: VPS'ni o'zi tanlaydi (O'zbekistonda), domen va GitHub `production` environment + `PROD_*` secret'larni o'zi sozlaydi.
> Kelishildi: serverda **root parol yo'q** — faqat SSH kalit bilan kiradigan `deploy` foydalanuvchisi (sudo'siz).
> Backup'ning ikkinchi nusxasi ham **O'zbekistonda** saqlanadi (qonun talabi).
> Repoda tayyor: `deploy-prod.yml`, `deploy/prod/backup.sh`, `deploy/prod/restore-test.sh`, `deploy/prod/disk-check.sh`.
> Ilyos qiymatlarni bergach 1–4-bo'limlar bajariladi va pastdagi jadval to'ldiriladi.

---

## 1. Server (O'zbekistondagi VPS)

Talab: **O'zbekistondagi** VPS (qonun talabi — `docs/arxitektura.md` 10-bo'lim), 2–4 vCPU, 4–8 GB RAM, 80+ GB SSD, Ubuntu 24.04 LTS.

Sozlash staging bilan bir xil: `runbook.md` 1-bo'lim (foydalanuvchi `deploy`, SSH kalit, UFW — faqat 22/80/443, Docker, `/opt/f2` ga klonlash).
Farqi: bu **alohida server** va undagi hamma narsa — yangi.
Kirish: **root paroli yo'q** (`PermitRootLogin no`, `PasswordAuthentication no`) — faqat SSH kalitli `deploy` foydalanuvchisi (`sudo` yo'q, faqat `docker` guruhida).

| Narsa | Qiymat |
| --- | --- |
| Server IP | _Ilyos tanlaydi — keyin to'ldiriladi_ |
| Provayder / shahar | O'zbekiston — _Ilyos tanlaydi_ |
| Domen | _Ilyos beradi (masalan `dental.<domen>.uz`)_ |

## 2. Sirlar (`/opt/f2/.env`, chmod 600) — hammasi YANGI

Staging sirlari ko'chirilmaydi. Yangi qiymatlar: `DB_PASSWORD=$(openssl rand -hex 24)`, `JWT_ACCESS_SECRET=$(openssl rand -hex 32)`.
Qolganlari: `NODE_ENV=production` (Swagger o'chiq), `COOKIE_SECURE=true`, `CLINIC_NAME`, `CLINIC_PHONE`, `CLINIC_TIMEZONE=Asia/Tashkent`.

## 3. Domen, DNS, SSL

1. DNS: `A` yozuv → server IP.
2. Let's Encrypt: `sudo apt install -y certbot` → `sudo certbot certonly --standalone -d <domen>` (80-port bo'sh turganda).
3. Xost nginx: 80 → 443 yo'naltirish, 443 da sertifikat, HSTS, proxy `127.0.0.1:8095` ga (staging'dagi kabi).
   Muhim: `docker-compose.prod.yml` da `web` 80-portni egallaydi. Xost nginx bilan to'qnashmasligi uchun serverda shu qator `"127.0.0.1:8095:80"` bo'ladi (staging'dagi kabi).
   ```nginx
   server { listen 80; server_name <domen>; return 301 https://$host$request_uri; }

   server {
       listen 443 ssl; http2 on; server_name <domen>;
       ssl_certificate     /etc/letsencrypt/live/<domen>/fullchain.pem;
       ssl_certificate_key /etc/letsencrypt/live/<domen>/privkey.pem;
       add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
       client_max_body_size 25m;   # #70: backend MAX_UPLOAD_MB=15 ga zaxira bilan
       location / {
           proxy_pass http://127.0.0.1:8095;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```
4. Tekshirish: `curl -I http://<domen>` → `301 https://...`; `curl https://<domen>/api/health` → `{"status":"ok",...}`;
   `curl -o /dev/null -w '%{http_code}' https://<domen>/api/docs` → `404` (Swagger o'chiq).
5. `sudo certbot renew --dry-run` — avto yangilanish ishlashini tekshirish.

## 4. GitHub: production environment

Repo → Settings → Environments → **New environment: `production`**:
- **Required reviewers: Ilyos** — u tasdiqlamaguncha `Deploy Production` ishga tushmaydi.
- Secrets (faqat shu environment'da): `PROD_HOST`, `PROD_USER`, `PROD_SSH_KEY`, `PROD_KNOWN_HOSTS`.
- Variables: `PROD_HOST` = domen.

Staging sirlari (`STAGING_*`) production'da ishlatilmaydi.

## 5. Deploy va rollback

- **Deploy:** Actions → `Deploy Production` → Run workflow → commit SHA kiritiladi (`main` tarixida bo'lishi shart) → Ilyos tasdiqlaydi → serverda `git checkout <SHA>` + `docker compose up -d --build` → `https://<domen>/api/health` 30 marta tekshiriladi.
- **Rollback:** workflow logida "Oldingi commit (rollback uchun): ..." qatori bor. O'sha SHA bilan `Deploy Production` ni qayta ishga tushiring (yoki serverda qo'lda: `cd /opt/f2 && git checkout <eski-SHA> && docker compose --env-file .env -f docker-compose.prod.yml up -d --build`).

## 6. Backup (har kuni 03:00, Toshkent)

Skript: `deploy/prod/backup.sh` (serverda `/opt/f2/deploy/prod/backup.sh`).

1. Bir marta: shifrlash kaliti yaratiladi — `gpg --full-generate-key` (shaxsiy kalit Ilyos va QA da, **serverda emas**). Faqat **ochiq kalit** serverga qo'yiladi: `gpg --import f2-backup-public.asc`.
2. `/opt/f2/backup.env` (chmod 600): `GPG_RECIPIENT`, `RCLONE_REMOTE`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` — namunasi `deploy/prod/backup.env.example`.
3. Serverdan tashqaridagi joy: **O'zbekistondagi** ikkinchi server/papka (`rclone config` → `f2backup`). Boshqa davlatdagi saqlash mumkin emas (qonun).
4. Cron (`crontab -e`, `deploy` foydalanuvchisi):
   ```cron
   CRON_TZ=Asia/Tashkent
   mkdir -p /opt/f2/logs
   0 3 * * * bash /opt/f2/deploy/prod/backup.sh >> /opt/f2/logs/backup.log 2>&1
   0 * * * * bash /opt/f2/deploy/prod/disk-check.sh >> /opt/f2/logs/disk.log 2>&1
   ```
5. Saqlash: kunlik **14 kun**, haftalik (yakshanba) **4 hafta** — eskilari skript o'zi o'chiradi.
6. Xato bo'lsa — Telegramga xabar. Tekshirish: bir marta qo'lda ishga tushirib, log va Telegram xabarini ko'rish.

## 7. Tiklashni sinash (natija shu yerga yoziladi)

```bash
# backup faylini boshqa joydan olib, serverga qo'yamiz, so'ng:
/opt/f2/deploy/prod/restore-test.sh /path/f2-db-YYYY-MM-DD_0300.dump.gpg
```
Skript shifrni ochadi, `f2_restore_test` bazasiga tiklaydi, bemorlar soni / to'lovlar soni / to'lovlar summasini production bilan solishtiradi va vaqtni chiqaradi. Uploads arxivi vaqtinchalik papkaga ochilib, fayl soni solishtiriladi.

| Sana | Backup fayli | Tiklash vaqti | Bemorlar (prod / test) | To'lovlar soni | Summa | Mos keldimi | Kim |
| --- | --- | --- | --- | --- | --- | --- | --- |
| _to'ldiriladi_ | | | | | | | |

## 8. Monitoring

- **UptimeRobot** (yoki shunga o'xshash): `https://<domen>/api/health` har **5 daqiqada**, 2 marta ketma-ket xato bo'lsa → Telegram/email.
- **Disk:** `disk-check.sh` har soatda ishlaydi, 80% dan oshsa Telegramga yozadi.
- **Sinash:** servisni vaqtincha to'xtatib (`docker compose stop web`), ogohlantirish kelganini ko'rish va keyin qayta ko'tarish.

## 9. Kimda qanday kirish bor

| Kim | Nima | Izoh |
| --- | --- | --- |
| Ilyos | VPS admin (sudo), GitHub `production` tasdiqlovchi, backup shaxsiy kaliti | |
| Diyorbek (QA/DevOps) | `deploy` foydalanuvchisi (SSH kalit), backup shaxsiy kaliti | `sudo` yo'q |
| Boshqalar | kirish yo'q | |

## 10. Qabul mezonlari (T-60)

- [ ] Domen HTTPS bilan ochiladi, HTTP → HTTPS
- [ ] `NODE_ENV=production`, Swagger o'chiq
- [ ] Baza va backup O'zbekistondagi serverlarda
- [ ] Kunlik backup ishlaydi (14 kun + 4 hafta), xatoda Telegram xabar
- [ ] Backup'dan tiklash sinab ko'rilgan — natija va vaqt 7-bo'limda
- [ ] Monitoring ogohlantirishi sinalgan
- [ ] Rollback sinab ko'rilgan
