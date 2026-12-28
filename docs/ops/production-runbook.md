# F-2 Production Runbook (T-60)

Production serveri, domen, SSL, backup, tiklash, monitoring va rollback bo'yicha qo'llanma.
Staging haqida: [`runbook.md`](runbook.md).

> **Holat (25.12.2026):** Production ishlayapti: `https://dental.zyron.uz` (HTTP → 301 → HTTPS, HSTS bor) — ustoz tekshirdi.
> Kunlik backup 24.12 va 25.12 da soat 03:00 da OK o'tdi, Telegram xabari keldi.
> Server **Fransiyada (Contabo)** qoladi — **ustoz qarori, 25.12** (1-bo'lim).
> Backup nusxalari **faqat shu serverda**, shifrlangan tashqi nusxa **hozircha kerak emas** — **ustoz qarori, 25.12** (6-bo'lim).
> Tiklash sinovi **o'tkazildi (25.12.2026, MOS KELDI)** — 7.1-bo'lim. `disk-check.sh` **cron'ga qo'yildi (25.12)** — 8.2-bo'lim.
> Hali qilinmagan: UptimeRobot monitori (8.1-bo'lim), rollback sinovi (5.1-bo'lim) — **ustoz tartibi, 28.12.2026:** rollback sinovi 05.01.2027 da, avval UptimeRobot staging'da sinaladi (8.1).
> Serverda haqiqatda ishlaydigan **deploy skripti — `/opt/f2/zyron/promote.sh`** (repoda yo'q; repodagi `deploy/prod/deploy.sh` serverda ishlatilmaydi) — 5-bo'lim.
> Repoda tayyor: `deploy-prod.yml`, `deploy/prod/restore-test.sh`, `deploy/prod/disk-check.sh`.
> Serverda haqiqatda ishlaydigan backup skripti — `/opt/f2/zyron/backup.sh` (repodagi `deploy/prod/backup.sh` emas). Nusxalar hozircha **shifrlanmagan** (6-bo'lim).
> Serverda **root parol yo'q** — faqat SSH kalit bilan kiradigan `f2deploy` foydalanuvchisi (sudo'siz, faqat `docker` guruhida).

---

## 1. Server (Fransiyada — Contabo; ustoz qarori, 25.12)

> **Ustoz qarori, 25.12.2026:** server **Fransiyada (Contabo)** da qoladi.
> Talab — **O'zbekistondagi** VPS (`docs/arxitektura.md` 10-bo'lim) — bu talab bajarilmagan, lekin server Fransiyada qoladi (ustoz qarori, 25.12.2026).

Server: 2–4 vCPU, 4–8 GB RAM, 80+ GB SSD, Ubuntu 24.04 LTS.
Sozlash staging bilan bir xil: `runbook.md` 1-bo'lim (SSH kalit, UFW — faqat 22/80/443, Docker, `/opt/f2` ga klonlash), farqi — production foydalanuvchisi **`f2deploy`**.
Kirish: **root paroli yo'q** — faqat SSH kalitli `f2deploy` foydalanuvchisi (`sudo` yo'q, faqat `docker` guruhida). Klinika ham `f2deploy` nomidan ishlaydi; `/opt/f2/zyron`, `/opt/f2/zyron/backup.env` va `/var/backups/f2-zyron` shu foydalanuvchiga tegishli.

> **Server alohida emas, umumiy:** unda boshqa loyihalar ham turadi — disk va resurslar birgalikda ishlatiladi (disk foizi butun disk uchun).
> Klinika `/opt/f2/zyron` papkasida; konteynerlari `f2-zyron-db-1` va `f2-zyron-backend-1`. `/opt/f2` ning o'zi — staging papkasi, u yerda production compose fayli yo'q.

| Narsa | Qiymat |
| --- | --- |
| Domen | `dental.zyron.uz` |
| Provayder / joy | Contabo — Fransiya (vaqtincha) |
| Server IP | _serverda `curl ifconfig.me` bilan tekshiriladi — runbook'ka yozilmaydi_ |
| Boshqa loyihalar | shu serverda ham turadi — server umumiy |
| Kirish foydalanuvchisi | `f2deploy` (`sudo` yo'q, faqat `docker` guruhi) |
| Deploy skripti | `/opt/f2/zyron/promote.sh` (serverda; repoda yo'q) — 5-bo'lim |

## 2. Sirlar (`/opt/f2/.env`, chmod 600) — hammasi YANGI

Staging sirlari ko'chirilmaydi. Yangi qiymatlar: `DB_PASSWORD=$(openssl rand -hex 24)`, `JWT_ACCESS_SECRET=$(openssl rand -hex 32)`.
Qolganlari: `NODE_ENV=production` (Swagger o'chiq), `COOKIE_SECURE=true`, `CLINIC_NAME`, `CLINIC_PHONE`, `CLINIC_TIMEZONE=Asia/Tashkent`.
Yana ikkitasi:
- `WEB_BIND=127.0.0.1:8095` — `web` konteyneri faqat localhost'da tinglaydi (xost nginx orqasida, 3-bo'lim).
- `GIT_SHA` **yozilmaydi** — uni har deploy'da `promote.sh` beradi (`/api/health` dagi `version`).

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
- Secrets (faqat shu environment'da): `PROD_HOST` (IP yoki domen — SSH uchun), `PROD_USER` (= `f2deploy`), `PROD_SSH_KEY`, `PROD_KNOWN_HOSTS`.
- Variables: `PROD_HOST` = **domen** — health tekshiruvi `https://<domen>/api/health` ga boradi (IP bo'lsa SSL sertifikati mos kelmaydi).

**Deploy kaliti cheklangan bo'lishi shart.** `f2deploy` foydalanuvchisi `docker` guruhida, ya'ni kalit to'liq shell olsa — amalda root. Shuning uchun `~f2deploy/.ssh/authorized_keys` dagi GitHub kaliti oldiga:
```
command="/opt/f2/zyron/promote.sh",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding ssh-ed25519 AAAA... github-deploy
```
Shunda o'sha kalit bilan faqat `promote.sh` ishlaydi, workflow esa faqat SHA yuboradi. `promote.sh` — serverda, `/opt/f2/zyron` papkasida (papka egasi `root`, shuning uchun uni ustoz qo'yadi; repoda bu skript yo'q).

Staging sirlari (`STAGING_*`) production'da ishlatilmaydi.

## 5. Deploy va rollback

Serverdagi deploy skripti — `/opt/f2/zyron/promote.sh` (repoda yo'q; repodagi `deploy/prod/deploy.sh` serverda ishlatilmaydi). Log: `/opt/f2/logs/zyron-deploy.log`.

- **Deploy:** Actions → `Deploy Production` → Run workflow → SHA kiritiladi → Ilyos tasdiqlaydi → workflow SSH orqali faqat SHA ni yuboradi → serverdagi `promote.sh <sha>`:
  1. SHA **faqat staging'da hozir ishlab turgan** 40 belgili SHA bo'lishi kerak. Boshqa SHA bo'lsa skript **`exit 3`** bilan to'xtaydi — hech narsa deploy bo'lmaydi. Ya'ni avval staging'da tekshirilgan SHA chiqadi.
  2. **Deploy oldidan backup oladi** (6-bo'lim; `/var/backups/f2-zyron/`). Backend ishga tushganda `prisma migrate deploy` qiladi, migratsiya ortga qaytmaydi — shuning uchun backup majburiy.
  3. Yangi image'ni ko'taradi, oldingisini `:prev` tegi bilan saqlab qo'yadi (rollback uchun).
  4. Klinika health'ini kutadi: `/api/health` dagi **`version` aynan shu SHA** bo'lishi kerak (workflow ham `https://<domen>/api/health` ni 30 marta tekshiradi — eski konteyner "sog'lom" bo'lib qolsa ham o'tib ketmaydi).
- **Rollback:** eski SHA bilan qayta deploy qilinmaydi (`promote.sh` bunday SHA ni rad etadi). Buning uchun alohida buyruq bor — **qo'lda ustoz bajaradi** (9-bo'lim):
  ```bash
  sudo -u f2deploy /opt/f2/zyron/promote.sh rollback
  ```
  1. `:prev` tegdagi **oldingi image'ga** qaytaradi.
  2. Undan oldin **`prerollback` backup oladi** (6-bo'lim).
  3. **Migratsiyalar ortga qaytmaydi** — baza sxemasi eski holatga o'zi qaytmaydi; migratsiya o'zgargan bo'lsa, backup'dan tiklash alohida qaraladi (7-bo'lim).
  Log: `/opt/f2/logs/zyron-deploy.log`.

### 5.1. Rollback sinovi — qadamma-qadam

> **Ustoz qarori (28.12.2026):** sinov **05.01.2027** kuni (pilotning 2-kuni) o'tkaziladi. Sinovda sayt **1–2 daqiqa** ishlamaydi — sinov **klinika ish vaqtidan tashqarida** ustoz bilan kelishilgan vaqtda o'tadi.
> Buyruqni **ustoz bajaradi**, Diyorbek kuzatib boradi va natijani jadvalga yozadi.
> **Eslatma:** rollback `:prev` tegini o'zgartiradi — haqiqiy SHA'lar sinov kunida A-1 qadamda yozib olinadi (jadvalda «qaysi SHA dan qaysi SHA ga»).

`promote.sh rollback` nima qiladi (5-bo'limdagi qisqacha izoh, batafsil):
1. Avval **prerollback backup** oladi (baza + uploads, `/var/backups/f2-zyron/`).
2. `:prev` tegdagi image'ni `:current` qiladi. Rollback'dan oldingi `:current` (hozirgi SHA) image **tegsiz qoladi**; `:current` va `:prev` ikkalasi ham endi **oldingi SHA**ni ko'rsatadi.
3. `release.prev` faylini `release.env` ga ko'chiradi (oldingi SHA).
4. `backend` va `web` konteynerlarini qayta yaratadi.
5. Health'da `version` **oldingi SHA** bo'lguncha **120 soniya** gacha kutadi.

Log: `/opt/f2/logs/zyron-deploy.log`.

**A. Sinovdan oldin (serverda, `f2deploy` nomidan)**

1. Hozirgi va oldingi versiyani yozib olish:
   ```bash
   cat /opt/f2/zyron/release.env
   cat /opt/f2/zyron/release.prev
   docker image ls | grep f2-zyron
   ```
   `release.env` dagi SHA — hozirgi (sinovdan keyin «oldingi» bo'ladi), `release.prev` dagi SHA — rollback qaytaradigan versiya. `docker image ls` da `:current` va `:prev` teglari ko'rinadi.
2. **Migratsiyani tekshirish:** hozirgi va oldingi SHA orasida **Prisma migratsiyasi o'zgarganmi** (`git log --oneline <prev-sha>..<cur-sha> -- backend/prisma/` yoki PR'lar ro'yxati). Hozirgi versiyalar orasida Prisma o'zgarishi yo'q, lekin **sinov kuni shuni qayta tekshirish kerak** — chunki migratsiya ortga qaytmaydi (5-bo'lim).
3. Health: `curl -fsS https://dental.zyron.uz/api/health` — `version` hozirgi SHA ekanini yozib olish.

**B. Sinov (ustoz) — rollback**

4. Vaqtni belgilash: sinov klinika ish vaqtidan tashqarida, ustoz bilan kelishilgan vaqtda boshlanadi. Sayt ishlamagan vaqt yozib boriladi.
5. **Prerollback backup tekshiruvi (rollback oldidan):** rollback buyrug'ini berishdan avval backup holatini ko'rish — `/var/backups/f2-zyron/` da oxirgi kunlik backup borligini va `/opt/f2/logs/zyron-deploy.log` da xato yo'qligini tekshirish:
   ```bash
   ls -lh /var/backups/f2-zyron/
   ```
   `promote.sh rollback` ning o'zi ham **prerollback backup** oladi (1-band) — lekin oldidan mavjud backup joyida ekaniga ishonch hosil qiling. Backup yo'q yoki joy yetmasa (disk to'lgan bo'lsa) — rollback qilinmaydi, ustozga aytiladi.
6. Rollback:
   ```bash
   sudo -u f2deploy /opt/f2/zyron/promote.sh rollback
   ```
7. Qaytish vaqti: buyruq boshlangandan `curl https://dental.zyron.uz/api/health` dagi `version` **oldingi SHA** bo'lguncha ketgan vaqt (kutilgan: 1–2 daqiqa).
8. Tekshirish: brauzerda sayt ochiladi, health'dagi `version` = `release.prev` dagi SHA; `docker image ls | grep f2-zyron` — rollback'dan oldingi `:current` image endi tegsiz, `:current` va `:prev` ikkalasi oldingi SHA'ni ko'rsatadi; `/var/backups/f2-zyron/` da prerollback backup fayli bor (`ls -lh /var/backups/f2-zyron/ | grep prerollback`).

**C. Oldinga qaytish (sinovdan keyin)**

9. Rollback qilingan image'ni qaytarishning boshqa yo'li yo'q — **faqat `Deploy Production`** orqali: Actions → `Deploy Production` → Run workflow → **staging'da ishlab turgan SHA** → ustoz tasdiqlaydi.
   Bu qadam faqat saytni qaytaradi. **#91 dan keyingi yashil deploy bu yerda tekshirilmaydi** — u pilotdan oldingi Deploy Production'da tekshiriladi (10-bo'lim, pilot-reja 3-bo'lim).

**D. Natijani yozish**

| Sana | Qaysi SHA dan qaysi SHA ga | Qaytish vaqti | Sayt ishlamagan vaqt | Prerollback backup fayli | Oldinga qaytish (Deploy Production run) | Kim |
| --- | --- | --- | --- | --- | --- | --- |
| ___ | ___ → ___ | ___ | ___ daqiqa | ___ | ___ (run havolasi, yashil) | Ustoz (Diyorbek kuzatdi) |

Jadval bilan birga A-2 qadamming natijasi ham yoziladi: **Prisma migratsiyasi o'zgarganmi** (hozircha: o'zgarish yo'q). 10-bo'limdagi «Rollback sinab ko'rilgan» bandi sinovdan keyin belgilanadi.

## 6. Backup (har kuni 03:00 Toshkent = 23:00 CET)

> **Ustoz qarori, 25.12.2026:** **shifrlangan tashqi (offsite) backup hozircha kerak emas.** Nusxalar **faqat shu serverda** saqlanadi.
> 24.12 va 25.12 dagi backup'lar muvaffaqiyatli o'tdi; server bilan birga yo'qolish xavfi qabul qilingan.
> Nusxalar **shifrlanmagan** (gpg ham, shaxsiy kalit ham yo'q) — shuning uchun ular serverdan chiqarilmaydi (7-bo'lim, TZ 7-bandi).

Serverda **haqiqatda ishlaydigan** skript: `/opt/f2/zyron/backup.sh`. Repodagi `deploy/prod/backup.sh` (gpg + rclone varianti) serverda ishlatilmaydi.

1. Skript nima qiladi: `pg_dump -Fc` bilan baza dump'ini oladi → `pg_restore -l` bilan dump o'qilishini tekshiradi → uploads papkasini `tar` qiladi → `gzip -t` bilan arxiv butunligini tekshiradi.
2. Fayllar `/var/backups/f2-zyron/` da: `db_YYYYMMDD_030001_daily.dump` va `uploads_YYYYMMDD_030001_daily.tar.gz`. Deploy oldidagi nusxa ham shu yerda.
3. Sozlamalar: `/opt/f2/zyron/backup.env` (chmod 600) — `BOT_TOKEN`, `CHAT_ID` (shu bot orqali natija keladi).
4. Cron **server vaqti bilan 23:00** da (server vaqti CET) — Toshkentda bu **03:00**.
5. Saqlash: kunlik nusxa **14 kun**, deploy oldidagi nusxa **30 kun**. Haftalik nusxa yo'q.
6. Natija har kuni Telegramga **OK** yoki **XATO** bo'lib keladi. Xabar kelmay qolsa — cron ishlamayapti yoki server o'chiq. 24.12 va 25.12 xabarlari OK bo'lib keldi.

## 7. Tiklashni sinash (natija shu yerga yoziladi)

> **Holat:** 25.12.2026 — sinov o'tkazildi, **MOS KELDI**. 26.12.2026 — tuzatilgan skript bilan takroriy sinov: backup tiklandi, lekin prod raqamlari berilmagani uchun **taqqoslash o'tkazilmadi** (skript tuzatishini tekshirish). Natija 7.1 jadvalida. Bemor hali yo'q (T-61 import qilinmagan) bo'lgani uchun 17 jadvalning hammasi qo'shimcha solishtirildi.
> Serverdagi backup'lar **shifrlanmagan** (.gpg yo'q, shaxsiy kalit yo'q) — shuning uchun bemor ma'lumoti serverdan **chiqmaydi** (TZ 7-bandi). Sinov **production serverning o'zida** o'tkaziladi: vaqtinchalik `postgres:17` konteyneri (`f2_restore_test` bazasi) ochiladi, oxirida o'chiriladi. Kerak: `bash`, `docker`, `tar`.
> Skript production'ga tegmaydi: production bazasiga va konteynerlariga ham tegmaydi.

### 7.1. Qadamma-qadam

**A. Serverda (ustoz bilan birga) — production raqamlari va backup fayllari**

1. Production raqamlarini olish (keyin solishtirish uchun) — **`f2deploy` foydalanuvchisi bilan** (klinika `f2deploy` nomidan ishlaydi, u `docker` guruhida). Klinika `/opt/f2/zyron` da; konteynerlar `f2-zyron-db-1` va `f2-zyron-backend-1` (`/opt/f2` — staging, u yerda `docker-compose.prod.yml` yo'q):
   ```bash
   docker exec f2-zyron-db-1 psql -U f2 -d dental -tAc \
     'SELECT (SELECT count(*) FROM "Patient"), (SELECT count(*) FROM "Payment"), (SELECT COALESCE(sum("amount"),0) FROM "Payment");'
   docker exec f2-zyron-backend-1 sh -c 'find /data/uploads -type f | wc -l'
   ```
   Natija 3 ta son (`bemorlar|to'lovlar|summa`) va uploads fayllar soni — yozib oling.
2. Backup fayllarini ko'rish — `/var/backups/f2-zyron/`:
   ```bash
   ls -lh /var/backups/f2-zyron/ | grep daily
   ```
   Eng oxirgi `db_YYYYMMDD_030001_daily.dump` va `uploads_YYYYMMDD_030001_daily.tar.gz` olinadi. (Agar `ls` «permission denied» bersa — fayllar boshqa foydalanuvchida; ustoz o'qish huquqini beradi.)

**B. Serverning o'zida — tiklash sinovi**

3. Skript repoda: `deploy/prod/restore-test.sh`. Serverda u `disk-check.sh` bilan bir papkada — **`/opt/f2/zyron/restore-test.sh`** turadi. Bu papkaning egasi `root`, shuning uchun faylni **ustoz qo'yadi** (skript `/var/backups/f2-zyron/` ni o'qishi kerak, u `f2deploy` ga tegishli).
4. Serverda `f2deploy` nomidan ishga tushirish:
   ```bash
   bash /opt/f2/zyron/restore-test.sh /var/backups/f2-zyron/db_YYYYMMDD_030001_daily.dump /var/backups/f2-zyron/uploads_YYYYMMDD_030001_daily.tar.gz
   ```
   Skript: fayl `.gpg` bilan tugamasa gpg qadamini **o'tkazib yuboradi** → `f2_restore_test` bazasiga tiklaydi → bemorlar / to'lovlar soni / summani chiqaradi → uploads fayllar sonini sanaydi → vaqtinchalik konteynerni o'chiradi.
   Ochilgan fayllarni ko'rish kerak bo'lsa: `KEEP_WORK=1 bash /opt/f2/zyron/restore-test.sh ...` (papka yo'li chop etiladi, o'zingiz o'chirasiz).
5. A-dan olingan raqamlar bilan qayta ishga tushirish:
   ```bash
   PROD_PATIENTS=... PROD_PAYMENTS=... PROD_SUM=... PROD_UPLOADS=... bash /opt/f2/zyron/restore-test.sh <db.dump> <uploads.tar.gz>
   ```
   Oxirida **«MOS KELDI»** chiqishi kerak. «FARQ BOR» chiqsa: backup qachon olingani (03:00) bilan prod raqamlari qachon olinganini solishtiring — orada yangi yozuv bo'lgan bo'lishi mumkin.
6. Oxirida `docker ps -a | grep f2-restore-test` bo'sh bo'lishi kerak — vaqtinchalik konteyner o'chirilgan.

**C. Natijani yozish**

7. Pastdagi jadvalga yoziladi: sana, backup fayli, **tiklash vaqti** (skript chiqargan «Tiklash vaqti: N soniya»), sonlar, «MOS KELDI», kim bajargani.
8. 10-bo'limdagi «Backup'dan tiklash sinab ko'rilgan» bandini belgilash.
9. Xato chiqsa — matnni issue'ga yozish (`bug` label), keyin tuzatish.

| Sana | Backup fayli | Tiklash vaqti | Bemorlar (prod / test) | To'lovlar (prod / test) | Summa (prod / test) | Uploads (prod / test) | Mos keldimi | Kim |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 25.12.2026 | `db_20261225_030001_daily.dump`, `uploads_20261225_030001_daily.tar.gz` | 3 soniya (butun sinov 15 soniya) | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | MOS KELDI | Ustoz (NAVI bilan) |
| 26.12.2026 | `db_20261226_030002_daily.dump`, `uploads_20261226_030002_daily.tar.gz` | 2 soniya | — / 0 | — / 0 | — / 0 | — / 0 | taqqoslanmadi (skript tuzatishini tekshirish) | Ustoz |

26.12.2026 dagi takroriy sinov (tuzatilgan skript bilan): `restore-test.sh` **admin papkasidan (`/home/deploy`) aylanma yo'lsiz** ishga tushirildi — shu sababli `cd /` va to'liq yo'l tekshiruvi serverda ham tasdiqlandi. Backup 2 soniyada tiklandi, **exit 0**, vaqtinchalik konteyner qolmadi. Prod raqamlari berilmagani uchun skript «qo'lda solishtiring» degan xabar bilan tugadi — bu taqqoslash emas, skript tuzatishining (yo'l va `cd /`) ishlashini tekshirish edi. Nisbiy yo'l berilganda skript aniq xabar bilan **exit 2** beradi. Kunlik backup 26.12 da ham OK.

Qo'shimcha tekshiruv (25.12.2026): prod'da hali bemor yo'q, shuning uchun **17 jadvalning hammasi** prod bilan solishtirildi — hammasi mos: `User` 6, `Service` 15, `ServiceCategory` 4, `Chair` 3, `DoctorSchedule` 18, `AuditLog` 123, `RefreshToken` 56, `_prisma_migrations` 2. Vaqtinchalik konteyner o'chirildi (`docker ps -a | grep f2-restore-test` bo'sh).

### 7.2. Production'ni backup'dan haqiqiy tiklash (baza buzilganda)

> **7.1 sinovdan farqi:** 7.1 — backup **o'qiladimi** degan sinov, production'ga tegmaydi. 7.2 — production bazasi buzilganda yoki ma'lumot yo'qolganda uni **haqiqatan** backup'dan tiklash. Bu amal **production'ni o'zgartiradi**, shuning uchun **faqat ustoz bajaradi**.
> `promote.sh rollback` bazani tiklamaydi (5-bo'lim) — u faqat eski image'ga qaytaradi. Baza uchun shu 7.2 ishlatiladi.
> **Ma'lumot yo'qoladi:** backup olingandan keyin (03:00) kiritilgan yozuvlar tiklashda yo'qoladi. Shuning uchun avval hozirgi holatning nusxasi olinadi (2-qadam).

Barcha buyruqlar `/opt/f2/zyron` papkasida, **`f2deploy` foydalanuvchisi** nomidan bajariladi. Qulaylik uchun qisqartma:
```bash
cd /opt/f2/zyron
COMPOSE="docker compose --env-file /opt/f2/zyron/.env -f /opt/f2/zyron/compose.yml --project-directory /opt/f2/zyron"   # promote.sh dagi bilan bir xil; loyiha nomi compose.yml ichidagi «name: f2-zyron» dan olinadi, shuning uchun -p shart emas
```

1. **Backup faylini tanlash** — eng oxirgi, ishonchli `daily` nusxa:
   ```bash
   ls -lh /var/backups/f2-zyron/ | grep daily
   ```
   Kerak: `db_YYYYMMDD_030001_daily.dump` va **o'sha sanadagi** `uploads_YYYYMMDD_030001_daily.tar.gz`. Ikkisi bir xil sanada bo'lishi kerak.

2. **Hozirgi (buzilgan) holatning nusxasini olish** — keyin nima o'zgarganini solishtirish uchun:
   ```bash
   /opt/f2/zyron/backup.sh prerestore
   ls -lh /var/backups/f2-zyron/ | grep pre
   ```
   `backup.sh prerestore` baza va uploads nusxasini **bir xil nom bilan** oladi, dump o'qilishini tekshiradi va bu fayllar 30 kunlik tozalash shabloniga (`*_pre*`) tushadi.
   Baza umuman ochilmasa `backup.sh prerestore` XATO beradi — **faqat shu holatda** uploads'ni qo'lda arxivlaymiz va davom etamiz:
   ```bash
   docker run --rm -v f2-zyron_uploads:/data/uploads -v /var/backups/f2-zyron:/backup postgres:17 \
     tar -czf /backup/uploads_pre_$(date +%Y%m%d_%H%M%S).tar.gz -C /data/uploads .
   ```
   (Volume nomi boshqacha bo'lsa: `docker volume ls | grep uploads`.)

3. **Web va backend'ni to'xtatish** — baza bilan ishlayotgan hamma ulanish uziladi, yangi yozuv tushmaydi. **`db` konteyneri to'xtatilmaydi**:
   ```bash
   $COMPOSE stop web backend
   ```
   Tekshirish: `docker ps | grep f2-zyron` — faqat `f2-zyron-db-1` qolishi kerak.

4. **Bazani tiklash** (`--clean` — eski jadvallarni o'chirib, dump'dagilarni qaytadan yaratadi; `--if-exists` — mavjud bo'lmagan jadvalda xato bermaydi; `--single-transaction` — hammasi bitta tranzaksiyada; `--exit-on-error` — birinchi xatoda to'xtaydi):
   ```bash
   docker exec -i f2-zyron-db-1 pg_restore -U f2 -d dental --clean --if-exists --single-transaction --exit-on-error < /var/backups/f2-zyron/db_YYYYMMDD_030001_daily.dump
   ```
   Tiklash **yo hammasi bilan o'tadi, yo hech narsa o'zgarmaydi** — baza yarim holatda qolmaydi. Buyruq xato bilan to'xtasa, davom etmang: baza avvalgi holicha qoladi, xato matnini saqlab, ustozga yuboring.

5. **Uploads'ni joyiga qaytarish** — avval hozirgi fayllar tozalanadi, keyin arxiv ochiladi (arxiv ichida `./` — ya'ni `/data/uploads` ning o'zi):
   ```bash
   docker run --rm -v f2-zyron_uploads:/data/uploads -v /var/backups/f2-zyron:/backup:ro postgres:17 \
     sh -c 'rm -rf /data/uploads/* && tar -xzf /backup/uploads_YYYYMMDD_030001_daily.tar.gz -C /data/uploads'
   ```

6. **Konteynerlarni qayta ishga tushirish va tekshirish:**
   ```bash
   $COMPOSE start web backend
   docker ps | grep f2-zyron
   docker exec f2-zyron-db-1 psql -U f2 -d dental -tAc \
     'SELECT (SELECT count(*) FROM "Patient"), (SELECT count(*) FROM "Payment"), (SELECT COALESCE(sum("amount"),0) FROM "Payment");'
   docker exec f2-zyron-backend-1 sh -c 'find /data/uploads -type f | wc -l'
   curl -fsS https://dental.zyron.uz/api/health
   ```
   - Backend ishga tushganda `prisma migrate deploy` qiladi. Backup olingandan keyin yangi migratsiyali deploy bo'lgan bo'lsa, tiklangan baza o'sha migratsiyadan oldingi holatda bo'ladi va Prisma uni **qayta qo'llaydi**. Yangi migratsiya qo'llanmaydi deyish faqat backup'dan keyin migratsiyali deploy **bo'lmagan** holat uchun to'g'ri.
   - Sonlar 7.1 dagi jadvaldagi backup sonlariga mos kelishi kerak; health javobida `version` joriy SHA bo'lishi kerak.
   - Sayt brauzerda ochilib, bemorlar va rasm (uploads) ko'rinishi tekshiriladi.

7. **Natijani yozish:** sana, qaysi backup faylidan tiklangan, necha daqiqa ketgani, sonlar, `*_pre_*` nusxalari qayerda qolgani, kim bajargani — 7.1 dagi jadvalga yangi qator bo'lib yoziladi. Xato chiqsa — matn issue'ga (`bug` label).
   Keraksiz bo'lib qolgan `*_pre_*` fayllarni o'chirishdan oldin ustoz bilan kelishiladi (ular 30 kunlik tozalash shabloniga o'zi tushadi).

## 8. Monitoring

> **Holat (26.12.2026):** `disk-check.sh` serverda **cron'ga qo'yildi** (8.2), skriptning serverdagi nusxasi PR #109 (`c04c373`) dagi bilan bir xil. **UptimeRobot monitori hali yo'q** (8.1) — 28.12 tartibi: avval staging monitori, «DOWN» sinovi, keyin production (8.1). Server diski hozir **75% band** — bu **butun disk** (server boshqa loyihalar bilan umumiy), 80% chegaraga yaqin.

### 8.1. UptimeRobot — avval staging'da sinash

> **Ustoz tartibi (28.12.2026):** UptimeRobot akkauntini **Diyorbek ochadi**. Avval **staging** monitori sinaladi, keyin **production** monitori qo'shiladi. «DOWN» xabarini sinash uchun staging web'ni **ustoz 10 daqiqaga to'xtatadi, keyin qayta yoqadi**. Akkaunt paroli va API kaliti **guruhga, repoga yoki skrinshotga yozilmaydi**.

Ogohlantirishni sinash uchun **production'ni to'xtatmang** — avval staging'da ko'riladi.

1. UptimeRobot'da akkaunt ochiladi, alert contact → **Email** (akkaunt pochtasi) ishlatiladi. Telegram integratsiyasi bepul rejada **qulflangan** (Solo tarifda) — shuning uchun bepul bo'lgan email ogohlantirishi olinadi. (28.12: Telegram kartasida qulf belgisi ko'rindi.)
2. **Staging monitori** qo'shiladi: turi HTTP(s), URL `https://dental.84-46-252-77.sslip.io/api/health`, interval **5 daqiqa**.
3. «DOWN» sinovi: **ustoz** staging web'ni 10 daqiqaga to'xtatadi — 5–10 daqiqa ichida pochtaga «DOWN» xabari kelishi kerak. Keyin ustoz web'ni qayta yoqadi — «UP» xabari keladi. (Staging web'ni to'xtatish/yoqish: `docker stop f2-staging-web-1` / `docker start f2-staging-web-1` — **compose emas**: `/opt/f2/.env` fayli `600 f2deploy` egaligida, admin uni o'qiy olmaydi, shuning uchun `docker compose --env-file` buyrug'i ishlamaydi.)
4. Sinov o'tgach **production monitori** qo'shiladi: `https://dental.zyron.uz/api/health`, interval **5 daqiqa**, xuddi shu email alert contact. Production to'xtatilmaydi.
5. Natija shu jadvalga yoziladi:

| Sana | Kim | Monitor (manzil) | Interval | «DOWN» xabari | «UP» xabari |
| --- | --- | --- | --- | --- | --- |
| ___ | ___ | staging — `https://dental.84-46-252-77.sslip.io/api/health` | 5 daqiqa | ___ | ___ |
| ___ | ___ | production — `https://dental.zyron.uz/api/health` | 5 daqiqa | — (production to'xtatilmaydi) | — |

### 8.2. Disk tekshiruvi (`disk-check.sh`)

Skript repoda bor: `deploy/prod/disk-check.sh` — disk **80%** dan oshsa Telegramga yozadi. Foiz **butun disk** uchun (server boshqa loyihalar bilan umumiy). `/opt/f2` da repo klon qilinmagan, shuning uchun skript serverda **`/opt/f2/zyron/`** papkasida turadi. Token va chat id `/opt/f2/zyron/backup.env` dan olinadi (u yerda nomlar `BOT_TOKEN`, `CHAT_ID`; skript `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` nomlarini ham tushunadi). Serverda (ustoz bilan birga):

1. Skriptni serverga qo'yish: `/opt/f2/zyron/disk-check.sh` (papka egasi `root`, shuning uchun faylni **ustoz qo'yadi**; `restore-test.sh` ham shu yerda). Keyin: `chmod +x /opt/f2/zyron/disk-check.sh`.
2. Cron'ga qo'yish — **`f2deploy` foydalanuvchisining crontab'i** (`crontab -e`, `f2deploy` nomidan), har soatda. Log papkasi `/opt/f2/logs` (egasi `f2deploy`; backup log'i ham shu yerda). Cron qatori:
   ```cron
   0 * * * * bash /opt/f2/zyron/disk-check.sh >> /opt/f2/logs/zyron-disk.log 2>&1
   ```
   Nega `f2deploy`: `backup.env` (600) va `/var/backups/f2-zyron` (700) shu foydalanuvchiga tegishli — `deploy` nomidan ishga tushsa skript ularni o'qiy olmay, `exit 1` bilan yiqilardi.
3. Qo'lda sinash (`f2deploy` nomidan): `bash /opt/f2/zyron/disk-check.sh; df -h /` — hozir 75%, xabar **kelmasligi** kerak (80% dan past). Xabar kelishini bir marta `LIMIT=50 bash /opt/f2/zyron/disk-check.sh` bilan sinab ko'rish mumkin — Telegramga ogohlantirish keladi.
4. Bir soatdan keyin cron ishlaganini `journalctl` dan ko'rish (cron'ning o'z jurnali):
   ```bash
   sudo journalctl -u cron --since today | grep disk-check
   ```
   **Nega log fayl emas:** `disk-check.sh` faqat disk **80%** dan oshganda xabar yozadi — disk 80% dan past bo'lsa skript hech narsa chiqarmaydi va `/opt/f2/logs/zyron-disk.log` **bo'sh** qoladi (cron 22 marta ishlagan bo'lsa ham). Shuning uchun cron ishlaganini `journalctl` dan ko'riladi (ustoz izohi, 26.12.2026).

**Bajarildi (25.12.2026, ustoz):**
- `/opt/f2/zyron/disk-check.sh` va `restore-test.sh` serverga qo'yildi — nusxalarning sha256'si repodagi bilan mos.
- `f2deploy` crontab'iga qo'shildi: `0 * * * * … >> /opt/f2/logs/zyron-disk.log`.
- Qo'lda ishga tushirilganda disk **75%** edi — xabar **ketmadi** (to'g'ri, 80% dan past). `LIMIT=50 bash /opt/f2/zyron/disk-check.sh` bilan sinovda ogohlantirish **Telegramga keldi**.
- Qo'shimcha tuzatish: `restore-test.sh` va `disk-check.sh` boshiga `cd /` qo'yildi — aks holda admin papkasidan ishga tushirilganda 5-qadamdagi `find` boshqa papkalarga tiqilib «Permission denied» berardi. **Serverdagi nusxalar yangilandi (26.12.2026, ustoz):** `/opt/f2/zyron/restore-test.sh` va `disk-check.sh` endi PR #109 (`c04c373`) dagi bilan bir xil, sha256 mos.

## 9. Kimda qanday kirish bor

| Kim | Nima | Izoh |
| --- | --- | --- |
| Ilyos | VPS admin (sudo), GitHub `production` tasdiqlovchi | |
| Diyorbek (QA/DevOps) | Hozircha serverga kirish yo'q | Serverdagi ishlar (tiklash sinovi, `LIMIT=50`) ustoz bilan birga bajariladi |
| Boshqalar | kirish yo'q | |

Izohlar (25.12.2026, ustoz izohidan keyin):
- **«Backup shaxsiy kaliti» qatori yo'q** — hozir shifrlash umuman yo'q (6-bo'lim), shuning uchun kalit ham yo'q.
- Server **alohida emas, umumiy** — unda boshqa loyihalar ham turadi.
- **Jadvalni ustoz bilan tasdiqlash kerak:** serverda ustoz yoki boshqa admin bo'lsa, shu jadvalga qo'shiladi.

## 10. Qabul mezonlari (T-60)

- [x] Domen HTTPS bilan ochiladi, HTTP → HTTPS (301), HSTS bor — 25.12 ustoz tekshirdi
- [x] `NODE_ENV=production`, Swagger o'chiq — 25.12: `/api/docs` → 404, `NODE_ENV=production` (23.12 da ham tekshirilgan)
- [ ] Baza va backup **O'zbekistondagi** serverlarda — bajarilmagan (server Fransiyada, Contabo). Og'ish qabul qilingan, ustoz qarori 25.12.2026 (1-bo'lim)
- [x] Kunlik backup ishlaydi (24.12, 25.12 03:00 OK, Telegram xabari keldi); saqlash: 14 kun + deploy oldidagi 30 kun
- [ ] Backup'ning shifrlangan tashqi nusxasi — bajarilmagan (nusxalar faqat shu serverda). Og'ish qabul qilingan, ustoz qarori 25.12.2026 (6-bo'lim)
- [x] Backup'dan tiklash sinab ko'rilgan — 25.12.2026, 3 soniya, MOS KELDI (7.1)
- [ ] Monitoring ogohlantirishi sinalgan (8-bo'lim) — disk ogohlantirishi Telegramga keldi (25.12, `LIMIT=50`); UptimeRobot hali yo'q (8.1)
- [x] `disk-check.sh` serverda cron'ga qo'yilgan — 25.12.2026 (8.2)
- [ ] Rollback sinab ko'rilgan — rejalashtirilgan: 05.01.2027 (5.1-bo'lim)
- [ ] #91 merge'idan keyin Deploy Production yashil o'tdi — **pilotdan oldingi Deploy Production'da** tekshiriladi (rollback sinovidan keyingi qaytishda emas): T-61 importi uchun #108 prod'da bo'lishi shart, T-61 esa pilotdan oldin yopiladi (28.12 ustoz ko'rigi)
