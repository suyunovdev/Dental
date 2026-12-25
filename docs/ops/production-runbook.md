# F-2 Production Runbook (T-60)

Production serveri, domen, SSL, backup, tiklash, monitoring va rollback bo'yicha qo'llanma.
Staging haqida: [`runbook.md`](runbook.md).

> **Holat (25.12.2026):** Production ishlayapti: `https://dental.zyron.uz` (HTTP → 301 → HTTPS, HSTS bor) — ustoz tekshirdi.
> Kunlik backup 24.12 va 25.12 da soat 03:00 da OK o'tdi, Telegram xabari keldi.
> Server hozircha **Fransiyada (Contabo)** — bu O'zbekiston talabiga mos emas, **ochiq, ustoz qarori kutilmoqda** (1-bo'lim).
> Backup nusxalari **faqat shu serverda**, shifrlangan tashqi nusxa hali yo'q — **ochiq, ustoz qarori kutilmoqda** (6-bo'lim).
> Hali qilinmagan: tiklash sinovi (7-bo'lim), monitoring (8-bo'lim, `disk-check.sh` cron'da yo'q).
> Repoda tayyor: `deploy-prod.yml`, `deploy/prod/deploy.sh` (serverda `/opt/f2/deploy.sh`), `deploy/prod/backup.sh`, `deploy/prod/restore-test.sh`, `deploy/prod/disk-check.sh`.
> Serverda **root parol yo'q** — faqat SSH kalit bilan kiradigan `deploy` foydalanuvchisi (sudo'siz).

---

## 1. Server (hozircha Fransiyada — Contabo)

> **⚠ Ochiq, ustoz qarori kutilmoqda:** talab — **O'zbekistondagi** VPS (qonun talabi — `docs/arxitektura.md` 10-bo'lim).
> Hozir server **Fransiyada (Contabo)** da turadi, ya'ni bu talab bajarilmagan. Server O'zbekistonga ko'chiriladimi yoki boshqa yechim bo'ladimi — ustoz aytadi.

Server: 2–4 vCPU, 4–8 GB RAM, 80+ GB SSD, Ubuntu 24.04 LTS.
Sozlash staging bilan bir xil: `runbook.md` 1-bo'lim (foydalanuvchi `deploy`, SSH kalit, UFW — faqat 22/80/443, Docker, `/opt/f2` ga klonlash).
Kirish: **root paroli yo'q** — faqat SSH kalitli `deploy` foydalanuvchisi (`sudo` yo'q, faqat `docker` guruhida).

| Narsa | Qiymat |
| --- | --- |
| Domen | `dental.zyron.uz` |
| Provayder / joy | Contabo — Fransiya (vaqtincha) |
| Server IP | _serverda `curl ifconfig.me` bilan tekshiriladi — runbook'ka yozilmaydi_ |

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

> **⚠ Ochiq, ustoz qarori kutilmoqda:** nusxalar **faqat shu serverda** saqlanadi, shifrlangan **tashqi (offsite) nusxa hali yo'q**.
> 24.12 va 25.12 dagi backup'lar muvaffaqiyatli o'tdi, lekin ularni server bilan birga yo'qolish xavfi bor (server nosozligi, o'chirib qo'yilishi).
> Tashqi nusxa qayerga va qanday qo'yilishi (O'zbekistondagi server/papka) — ustoz aytadi. Qaror chiqqach 3-band to'ldiriladi.

Skript: `deploy/prod/backup.sh` (serverda `/opt/f2/deploy/prod/backup.sh`).

1. Bir marta: shifrlash kaliti yaratiladi — `gpg --full-generate-key` (shaxsiy kalit Ilyos va QA da, **serverda emas**). Faqat **ochiq kalit** serverga qo'yiladi: `gpg --import f2-backup-public.asc`.
2. `/opt/f2/backup.env` (chmod 600): `GPG_RECIPIENT`, `RCLONE_REMOTE`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` — namunasi `deploy/prod/backup.env.example`.
3. Saqlash joyi: hozir `RCLONE_REMOTE` **shu serverdagi** papkaga yozadi — tashqi nusxa emas.
   **Ochiq, ustoz qarori kutilmoqda:** shifrlangan nusxani serverdan tashqariga (O'zbekiston talabiga mos joyga) qanday chiqaramiz (`rclone config` → `f2backup`).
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
5. Saqlash: kunlik nusxa **14 kun**, deploy oldidagi nusxa **30 kun** (ustoz ma'lumoti).
   Skriptda yakshanba kuni haftalik nusxa ham olinadi va u 28 kun saqlanadi (`KEEP_WEEKS=28`).
6. Xato bo'lsa — Telegramga xabar; **muvaffaqiyatda ham qisqa "F-2 backup OK"** xabari keladi. Cron umuman ishlamay qolsa xabar kelmay qoladi — shundan bilinadi. Ixtiyoriy: `backup.env` ga `HEARTBEAT_URL` (UptimeRobot ping URL) qo'yilsa, har muvaffaqiyatli backupdan keyin o'sha yerga signal ketadi. Tekshirish: bir marta qo'lda ishga tushirib, log va Telegram xabarini ko'rish.

## 7. Tiklashni sinash (natija shu yerga yoziladi)

> **Holat: hali o'tkazilmagan (25.12.2026).** Serverda **ustoz bilan birga** bajariladi. Hozir production'da haqiqiy bemor yo'q (T-61 import qilinmagan) — sinash uchun eng qulay payt.
> Sinov **production serverda emas**, backup'ning **shaxsiy kaliti bor alohida mashinada** (Ilyos yoki QA kompyuteri) o'tkaziladi — serverda faqat ochiq kalit bor, shifrni u yerda ochib bo'lmaydi. Kerak: `bash`, `docker`, `gpg`, `tar`.
> Skript production'ga tegmaydi: vaqtinchalik `postgres:17` konteyneri ochiladi, unga tiklanadi va oxirida o'chiriladi.

### 7.1. Qadamma-qadam

**A. Serverda (ustoz bilan birga) — production raqamlari va backup fayllari**

1. Production raqamlarini olish (keyin solishtirish uchun) — `deploy` foydalanuvchisi bilan:
   ```bash
   cd /opt/f2
   docker compose --env-file .env -f docker-compose.prod.yml exec -T db psql -U f2 -d dental -tAc \
     'SELECT (SELECT count(*) FROM "Patient"), (SELECT count(*) FROM "Payment"), (SELECT COALESCE(sum("amount"),0) FROM "Payment");'
   docker compose --env-file .env -f docker-compose.prod.yml exec -T backend sh -c 'find /data/uploads -type f | wc -l'
   ```
   Natija 3 ta son (`bemorlar|to'lovlar|summa`) va uploads fayllar soni — yozib oling.
2. Backup fayllari qayerda turganini ko'rish: `grep RCLONE_REMOTE /opt/f2/backup.env`.
   Papka ichida `daily/<SANA>_0300/` bo'limlari bor; eng oxirgisidan ikkita fayl olinadi:
   `f2-db-YYYY-MM-DD_0300.dump.gpg` va `f2-uploads-YYYY-MM-DD_0300.tar.gz.gpg`.

**B. Shaxsiy kaliti bor mashinada (Ilyos yoki QA kompyuteri)**

3. Shu ikkita faylni serverdan (scp yoki rclone bilan) shu mashinaga olib kelish.
4. Loyiha papkasida (repo ichida) turib skriptni ishga tushirish:
   ```bash
   ./deploy/prod/restore-test.sh f2-db-YYYY-MM-DD_0300.dump.gpg f2-uploads-YYYY-MM-DD_0300.tar.gz.gpg
   ```
   Skript: gpg bilan ochadi → `f2_restore_test` bazasiga tiklaydi → bemorlar / to'lovlar soni / summani chiqaradi → uploads fayllar sonini sanaydi → konteynerni o'chiradi.
   Ochilgan fayllarni ko'rish kerak bo'lsa: `KEEP_WORK=1 ./deploy/prod/restore-test.sh ...`.
5. A-dan olingan raqamlar bilan qayta ishga tushirish:
   ```bash
   PROD_PATIENTS=... PROD_PAYMENTS=... PROD_SUM=... PROD_UPLOADS=... ./deploy/prod/restore-test.sh <db.gpg> <uploads.gpg>
   ```
   Oxirida **«MOS KELDI»** chiqishi kerak. «FARQ BOR» chiqsa: backup qachon olingani (03:00) bilan prod raqamlari qachon olinganini solishtiring — orada yangi yozuv bo'lgan bo'lishi mumkin.

**C. Natijani yozish**

6. Pastdagi jadvalga yoziladi: sana, backup fayli, **tiklash vaqti** (skript chiqargan «Tiklash vaqti: N soniya»), sonlar, «MOS KELDI», kim bajargani.
7. 10-bo'limdagi «Backup'dan tiklash sinab ko'rilgan» bandini belgilash.
8. Xato chiqsa — matnni issue'ga yozish (`bug` label), keyin tuzatish.

| Sana | Backup fayli | Tiklash vaqti | Bemorlar (prod / test) | To'lovlar (prod / test) | Summa (prod / test) | Uploads (prod / test) | Mos keldimi | Kim |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| _to'ldiriladi_ | | | | | | | | | |

## 8. Monitoring

> **Holat (25.12.2026): hali sozlanmagan.** UptimeRobot monitori ham, serverda `disk-check.sh` cron'i ham yo'q. Server diski hozir **75% band** — 80% chegaraga yaqin, shuning uchun disk tekshiruvi birinchi navbatda qo'yiladi.

### 8.1. UptimeRobot — avval staging'da sinash

Ogohlantirishni sinash uchun **production'ni to'xtatmang** — avval staging'da ko'riladi.

1. UptimeRobot'da **staging** manziliga monitor qo'shish: turi HTTP(s), URL `https://<staging-domen>/api/health`, interval **5 daqiqa**, alert contact → Telegram.
2. Staging serverda web'ni vaqtincha to'xtatish (staging'ning o'z compose fayli bilan, `/opt/f2` papkasida):
   ```bash
   docker compose --env-file /opt/f2/.env -f /opt/f2/compose.yml --project-directory /opt/f2 stop web
   ```
3. 5–10 daqiqa ichida Telegramga «DOWN» xabari kelishi kerak. Keyin web'ni qayta ko'tarish:
   ```bash
   docker compose --env-file /opt/f2/.env -f /opt/f2/compose.yml --project-directory /opt/f2 start web
   ```
   va «UP» xabari keladi.
4. Ishlaganini ko'rgach, xuddi shu monitorni production'ga qo'shish: `https://dental.zyron.uz/api/health`.
5. Natija (sana, kim, qaysi manzil) shu yerga yoziladi: _to'ldiriladi_.

### 8.2. Disk tekshiruvi (`disk-check.sh`)

Skript repoda bor: `deploy/prod/disk-check.sh` — disk **80%** dan oshsa Telegramga yozadi. Telegram sozlamalari `/opt/f2/backup.env` dan olinadi (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`). Serverda (ustoz bilan birga):

1. Skript serverda `/opt/f2/deploy/prod/disk-check.sh` da turibdi (repo bilan keladi), `chmod +x`.
2. Cron'ga qo'yish (`crontab -e`, 6-bo'limdagi bilan bir xil qator), har soatda:
   ```cron
   0 * * * * bash /opt/f2/deploy/prod/disk-check.sh >> /opt/f2/logs/disk.log 2>&1
   ```
3. Qo'lda sinash: `bash /opt/f2/deploy/prod/disk-check.sh; df -h /` — hozir 75%, xabar **kelmasligi** kerak (chunki 80% dan past). Xabar kelishini bir marta `LIMIT=50 bash /opt/f2/deploy/prod/disk-check.sh` bilan sinab ko'rish mumkin — Telegramga ogohlantirish keladi.
4. Bir soatdan keyin cron ishlaganini log'dan ko'rish (`cat /opt/f2/logs/disk.log`).

## 9. Kimda qanday kirish bor

| Kim | Nima | Izoh |
| --- | --- | --- |
| Ilyos | VPS admin (sudo), GitHub `production` tasdiqlovchi, backup shaxsiy kaliti | |
| Diyorbek (QA/DevOps) | `deploy` foydalanuvchisi (SSH kalit), backup shaxsiy kaliti | `sudo` yo'q |
| Boshqalar | kirish yo'q | |

**Tekshiruv (25.12.2026):** jadval hozircha to'g'ri. Serverda boshqa kirish bo'lsa (masalan, ustoz yoki boshqa admin) — shu jadvalga qo'shiladi, o'zgarish bo'lsa Ilyos bilan tasdiqlanadi.

## 10. Qabul mezonlari (T-60)

- [x] Domen HTTPS bilan ochiladi, HTTP → HTTPS (301), HSTS bor — 25.12 ustoz tekshirdi
- [ ] `NODE_ENV=production`, Swagger o'chiq
- [ ] Baza va backup **O'zbekistondagi** serverlarda — hozircha Fransiyada (Contabo), **ochiq, ustoz qarori kutilmoqda**
- [x] Kunlik backup ishlaydi (24.12, 25.12 03:00 OK, Telegram xabari keldi); saqlash: 14 kun + deploy oldidagi 30 kun
- [ ] Backup'ning shifrlangan tashqi nusxasi — hozircha yo'q, **ochiq, ustoz qarori kutilmoqda**
- [ ] Backup'dan tiklash sinab ko'rilgan — natija va vaqt 7-bo'limda
- [ ] Monitoring ogohlantirishi sinalgan (8-bo'lim)
- [ ] `disk-check.sh` serverda cron'ga qo'yilgan (8.2)
- [ ] Rollback sinab ko'rilgan
- [ ] #91 merge'idan keyingi Deploy Production yashil o'tdi
