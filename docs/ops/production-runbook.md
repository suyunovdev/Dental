# F-2 Production Runbook (T-60)

Production serveri, domen, SSL, backup, tiklash, monitoring va rollback bo'yicha qo'llanma.
Staging haqida: [`runbook.md`](runbook.md).

> **Holat (21.12.2026):** Server tomonini Ilyos tayyorlaydi: VPS'ni o'zi tanlaydi (O'zbekistonda), domen va GitHub `production` environment + `PROD_*` secret'larni o'zi sozlaydi.
> Kelishildi: serverda **root parol yo'q** — faqat SSH kalit bilan kiradigan `deploy` foydalanuvchisi (sudo'siz).
> Backup'ning ikkinchi nusxasi ham **O'zbekistonda** saqlanadi (qonun talabi).
> Repoda tayyor: `deploy-prod.yml`, `deploy/prod/deploy.sh` (serverda `/opt/f2/deploy.sh`), `deploy/prod/backup.sh`, `deploy/prod/restore-test.sh`, `deploy/prod/disk-check.sh`.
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
Yana ikkitasi:
- `WEB_BIND=127.0.0.1:8095` — `web` konteyneri faqat localhost'da tinglaydi (xost nginx orqasida, 3-bo'lim).
- `GIT_SHA` **yozilmaydi** — uni har deploy'da `deploy.sh` beradi (`/api/health` dagi `version`).

## 3. Domen, DNS, SSL

1. DNS: `A` yozuv → server IP.
2. Let's Encrypt: `sudo apt install -y certbot` → `sudo certbot certonly --standalone -d <domen>` (80-port bo'sh turganda).
3. Xost nginx: 80 → 443 yo'naltirish, 443 da sertifikat, HSTS, proxy `127.0.0.1:8095` ga (staging'dagi kabi).
   Muhim: `docker-compose.prod.yml` da `web` porti `"${WEB_BIND:-80}:80"`. Serverdagi repodagi faylni **qo'lda tahrirlamang** (keyingi `git checkout` "local changes" bilan to'xtaydi) — `/opt/f2/.env` ga `WEB_BIND=127.0.0.1:8095` yozing, shunda port faqat localhost'da ochiladi (2-bo'lim).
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
- Secrets (faqat shu environment'da): `PROD_HOST` (IP yoki domen — SSH uchun), `PROD_USER`, `PROD_SSH_KEY`, `PROD_KNOWN_HOSTS`.
- Variables: `PROD_HOST` = **domen** — health tekshiruvi `https://<domen>/api/health` ga boradi (IP bo'lsa SSL sertifikati mos kelmaydi).

**Deploy kaliti cheklangan bo'lishi shart.** `deploy` foydalanuvchisi `docker` guruhida, ya'ni kalit to'liq shell olsa — amalda root. Shuning uchun serverda bir marta (root bilan):
```bash
install -m 755 /opt/f2/deploy/prod/deploy.sh /opt/f2/deploy.sh
```
va `~deploy/.ssh/authorized_keys` dagi GitHub kaliti oldiga:
```
command="/opt/f2/deploy.sh",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding ssh-ed25519 AAAA... github-deploy
```
Shunda o'sha kalit bilan faqat `deploy.sh` ishlaydi, workflow esa faqat SHA yuboradi.

Staging sirlari (`STAGING_*`) production'da ishlatilmaydi.

## 5. Deploy va rollback

- **Deploy:** Actions → `Deploy Production` → Run workflow → commit SHA kiritiladi → Ilyos tasdiqlaydi → workflow SSH orqali faqat SHA ni yuboradi → serverdagi `/opt/f2/deploy.sh`:
  1. SHA formatini (`^[0-9a-f]{40}$`) va `origin/main` tarixida ekanini tekshiradi;
  2. oldingi commitni chop etadi (rollback uchun) va `.last-deploy` ga yozadi;
  3. **checkout'dan oldin `backup.sh` ni ishga tushiradi** (backend ishga tushganda `prisma migrate deploy` qiladi — xato migratsiyani qaytarish uchun backup bor);
  4. `git checkout <SHA>` + `GIT_SHA=<SHA> docker compose up -d --build`.
  Keyin workflow `https://<domen>/api/health` ni 30 marta tekshiradi va **`version` aynan shu SHA** bo'lishini kutadi (eski konteyner "sog'lom" bo'lib qolsa ham o'tib ketmaydi).
- **Rollback:** `ssh deploy@<server> <eski-SHA>` — log'dagi "Oldingi commit (rollback uchun): ..." SHA si bilan `Deploy Production` ni qayta ishga tushiring (deploy.sh backup'ni yana oladi).

## 6. Backup (har kuni 03:00, Toshkent)

Skript: `deploy/prod/backup.sh` (serverda `/opt/f2/deploy/prod/backup.sh`).

1. Bir marta: shifrlash kaliti yaratiladi — `gpg --full-generate-key` (shaxsiy kalit Ilyos va QA da, **serverda emas**). Faqat **ochiq kalit** serverga qo'yiladi: `gpg --import f2-backup-public.asc`.
2. `/opt/f2/backup.env` (chmod 600): `GPG_RECIPIENT`, `RCLONE_REMOTE`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` — namunasi `deploy/prod/backup.env.example`.
3. Serverdan tashqaridagi joy: **O'zbekistondagi** ikkinchi server/papka (`rclone config` → `f2backup`). Boshqa davlatdagi saqlash mumkin emas (qonun).
4. Avval papkani yaratamiz (**crontab ichida emas** — crontab `mkdir` ni buyruq deb o'qib "bad minute" xatosi beradi):
   ```bash
   mkdir -p /opt/f2/logs
   ```
   Keyin `crontab -e` (`deploy` foydalanuvchisi):
   ```cron
   CRON_TZ=Asia/Tashkent
   0 3 * * * bash /opt/f2/deploy/prod/backup.sh >> /opt/f2/logs/backup.log 2>&1
   0 * * * * bash /opt/f2/deploy/prod/disk-check.sh >> /opt/f2/logs/disk.log 2>&1
   ```
5. Saqlash: kunlik **14 kun**, haftalik (yakshanba) **4 hafta** — eskilari skript o'zi o'chiradi.
6. Xato bo'lsa — Telegramga xabar; **muvaffaqiyatda ham qisqa "F-2 backup OK"** xabari keladi. Cron umuman ishlamay qolsa xabar kelmay qoladi — shundan bilinadi. Ixtiyoriy: `backup.env` ga `HEARTBEAT_URL` (UptimeRobot ping URL) qo'yilsa, har muvaffaqiyatli backupdan keyin o'sha yerga signal ketadi. Tekshirish: bir marta qo'lda ishga tushirib, log va Telegram xabarini ko'rish.

## 7. Tiklashni sinash (natija shu yerga yoziladi)

Sinov **production serverda emas**, backup **shaxsiy kaliti bor alohida mashinada** (Ilyos yoki QA kompyuteri) o'tkaziladi — serverda shaxsiy kalit yo'q, shifrlashni ochib bo'lmaydi. Kerak: `bash`, `docker`, `gpg`, `tar`.

1. Ikkinchi nusxadan backup fayllarini olib kelish: `f2-db-YYYY-MM-DD_0300.dump.gpg` va `f2-uploads-YYYY-MM-DD_0300.tar.gz.gpg`.
2. Repodagi skript bilan ishga tushirish (production compose'ga tegmaydi — vaqtinchalik `postgres:17` konteyneri ochiladi va oxirida o'chiriladi):
   ```bash
   ./deploy/prod/restore-test.sh f2-db-YYYY-MM-DD_0300.dump.gpg f2-uploads-YYYY-MM-DD_0300.tar.gz.gpg
   ```
   Skript: gpg bilan ochadi → konteynerga tiklaydi → bemorlar / to'lovlar soni / summani chiqaradi → **uploads arxivini ochib, fayl sonini sanaydi** → konteynerni o'chiradi. Ochilgan fayllarni ko'rish: `KEEP_WORK=1 ./deploy/prod/restore-test.sh ...`.
3. Production raqamlari bilan solishtirish uchun serverda:
   ```bash
   cd /opt/f2
   docker compose --env-file .env -f docker-compose.prod.yml exec -T db psql -U f2 -d dental -tAc \
     'SELECT (SELECT count(*) FROM "Patient"), (SELECT count(*) FROM "Payment"), (SELECT COALESCE(sum("amount"),0) FROM "Payment");'
   docker compose --env-file .env -f docker-compose.prod.yml exec -T backend sh -c 'find /data/uploads -type f | wc -l'
   ```
   Shu qiymatlar bilan sinovni qayta ishga tushiring:
   ```bash
   PROD_PATIENTS=... PROD_PAYMENTS=... PROD_SUM=... PROD_UPLOADS=... ./deploy/prod/restore-test.sh <db.gpg> <uploads.gpg>
   ```
   Oxirida **«MOS KELDI»** chiqishi kerak.

| Sana | Backup fayli | Tiklash vaqti | Bemorlar (prod / test) | To'lovlar (prod / test) | Summa (prod / test) | Uploads (prod / test) | Mos keldimi | Kim |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| _to'ldiriladi_ | | | | | | | | | |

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
