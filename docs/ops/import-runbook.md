# Klinika ma'lumotlarini import qilish runbook'i (T-61)

> **Asosiy qoida (TZ, T-61, 7-band):** Klinikaning **haqiqiy** bemor ma'lumotlari **faqat production serverda** bo'ladi. Noutbukda, staging'da, Git repoda yoki chatda haqiqiy fayl **umuman bo'lmaydi** (`--dry-run` uchun ham).

Aloqador hujjatlar:
- Skript: [`backend/scripts/import.ts`](../../backend/scripts/import.ts) va [`backend/scripts/import-lib.ts`](../../backend/scripts/import-lib.ts) (`COLUMN_MAP`)
- Soxta namuna fayllar: [`backend/scripts/samples/`](../../backend/scripts/samples/)
- Staging muhiti: [`runbook.md`](runbook.md)
- Production muhiti: [`production-runbook.md`](production-runbook.md)

---

## 0. Skript imkoniyatlari va Docker tayyorligi

`backend/Dockerfile` runtime qismiga `scripts/import.ts`, `scripts/import-lib.ts`, `src/common/password.ts` va `src/common/phone.ts` nusxalanadi, shuning uchun `docker exec -i <konteyner> npm run import -- ...` konteyner ichida to'g'ridan-to'g'ri ishlaydi (`.env` fayllari `600` huquqi bilan `f2deploy` ga tegishli, admin foydalanuvchi esa `docker` guruhida — unga `compose` ham, `.env` ham kerak emas).

Qo'llab-quvvatlanadigan parametrlar:
```text
npm run import -- --type=services|staff|patients --file=<yo'l> [--dry-run] [--errors-file=<yo'l>]
```
- Fayl turlari: `.xlsx` (birinchi varaq, `richText` va raqamli telefon qo'llab-quvvatlanadi) va `.csv` (UTF-8).
- **Dublikat qoidalari (idempotent):**
  - `services`: `toifa + nom` (toifa yo'q bo'lsa yaratiladi; kod unikalligi tekshiriladi).
  - `staff`: `username` (kichik harfda; `mustChangePassword = true`, vaqtinchalik parol **faqat bir marta stdout'ga chiqadi**).
  - `patients`: `normallashtirilgan telefon (+998...) + ism + familiya`.
- **Import tartibi:** `1) services` → `2) staff` → `3) patients`.
- Xato qatorlar `--errors-file` ga yoziladi (standart: `import-errors.csv`, serverda vaqtinchalik papkada).

---

## 1. Staging'da soxta namuna bilan tekshirish

Repodagi 100% soxta namuna fayllar (`backend/scripts/samples/`) ishlatiladi. Har bir faylda **1 tadan ataylab xato qator** bor — bu `--errors-file` ishlashini ham tasdiqlaydi.

| Fayl | Jami qator | Yaroqli | Xato | Kutilgan 1-import | Kutilgan 2-import (dublikat yo'q) |
| --- | :---: | :---: | :---: | --- | --- |
| `services-sample.csv` | 4 | 3 | 1 | `yangi=3, mavjud=0, xato=1` | `yangi=0, mavjud=3, xato=1` |
| `staff-sample.csv` | 3 | 2 | 1 | `yangi=2, mavjud=0, xato=1` | `yangi=0, mavjud=2, xato=1` |
| `patients-sample.csv` | 3 | 2 | 1 | `yangi=2, mavjud=0, xato=1` | `yangi=0, mavjud=2, xato=1` |

### Buyruqlar (staging serverda)

Admin foydalanuvchi `docker` guruhida bo'lgani uchun (`.env` ga ruxsat kerak emas) konteyner nomi bilan to'g'ridan-to'g'ri `docker exec` ishlatiladi:

```bash
CONTAINER=f2-staging-backend-1

# 1. Soxta namuna fayllarni konteynerga nusxalash (repo /opt/f2/src da klon qilingan)
docker exec -i "$CONTAINER" mkdir -p /tmp/f2-sample
docker cp /opt/f2/src/backend/scripts/samples/. "$CONTAINER:/tmp/f2-sample/"

# 2. Har bir tur uchun: --dry-run → haqiqiy import → qayta import (idempotentlik)
for t in services staff patients; do
  echo "=== $t: DRY-RUN ==="
  docker exec -i "$CONTAINER" npm run import -- \
    --type=$t \
    --file=/tmp/f2-sample/${t}-sample.csv \
    --dry-run \
    --errors-file=/tmp/f2-sample/${t}-errors.csv

  echo "=== $t: IMPORT ==="
  docker exec -i "$CONTAINER" npm run import -- \
    --type=$t \
    --file=/tmp/f2-sample/${t}-sample.csv \
    --errors-file=/tmp/f2-sample/${t}-errors.csv

  echo "=== $t: RE-IMPORT (dublikat chiqmasligi kerak) ==="
  docker exec -i "$CONTAINER" npm run import -- \
    --type=$t \
    --file=/tmp/f2-sample/${t}-sample.csv \
    --errors-file=/tmp/f2-sample/${t}-errors.csv
done

# 3. Vaqtinchalik xato fayllarni tekshirib o'chirish
docker exec -i "$CONTAINER" cat /tmp/f2-sample/patients-errors.csv
docker exec -i "$CONTAINER" rm -rf /tmp/f2-sample
```

### Staging natijalari jurnali

- **Lokal unit tekshiruv (`backend/scripts/import.spec.ts`, 2026-12-23):** ✅ `services`, `staff`, `patients` namuna fayllarining uchalasida ham `--dry-run`, 1-import va 2-import kutilgan natijani berdi (dublikat = 0, har birida 1 ta xato qator rad etildi).
- **Staging VPS sinovi (`version: 04082e4`, 2026-12-25):** ✅ Soxta namuna fayllar bilan `--dry-run`, haqiqiy import va qayta import sinovlari muvaffaqiyatli o'tkazildi:
  - **1-import:** `services` (yangi=3, xato=1), `staff` (yangi=2, xato=1), `patients` (yangi=2, xato=1). Har bir tur uchun `errors.csv` to'g'ri shakllandi.
  - **2-import (idempotentlik testi):** `services` (yangi=0, mavjud=3, xato=1), `staff` (yangi=0, mavjud=2, xato=1), `patients` (yangi=0, mavjud=2, xato=1) — qayta importda birorta ham dublikat yozuv yaratilmadi.
  - **Baza tekshiruvi:** `Service` (15 → 18), `User` (8 → 10), `Patient` (8 → 10). Yangi xodimlar (`sample_cashier_one`, `sample_dr_one`) uchun `mustChangePassword=true` o'rnatildi.
  - **Xavfsizlik & tozalash:** Vaqtinchalik parollar hech qayerga saqlanmadi va loglarga tushmadi, `/tmp/f2-sample` papkasi konteynerdan to'liq o'chirildi.

| Sana | Tur | Dry-run (`yangi/mavjud/xato`) | 1-import (`yangi/mavjud/xato`) | 2-import (`yangi/mavjud/xato`) | Kim | Izoh |
| --- | --- | :---: | :---: | :---: | --- | --- |
| 2026-12-25 | `services` | `3/0/1` (jami=4, `errors.csv`) | `3/0/1` (Service: 15→18) | `0/3/1` (dublikat yo'q) | Ustoz (NAVI) | Staging namuna test, 25.12 |
| 2026-12-25 | `staff` | `2/0/1` (jami=3, `errors.csv`) | `2/0/1` (User: 8→10) | `0/2/1` (dublikat yo'q) | Ustoz (NAVI) | Staging namuna test, `mustChangePassword=true` |
| 2026-12-25 | `patients` | `2/0/1` (jami=3, `errors.csv`) | `2/0/1` (Patient: 8→10) | `0/2/1` (dublikat yo'q) | Ustoz (NAVI) | Staging namuna test, 25.12 |

---

## 2. Production'da haqiqiy import (ustoz bajaradi)

> **Majburiy shart (deploy):** Production'da import qilishdan oldin PR `#108` **Deploy Production** orqali klinikaga (`/opt/f2/zyron`) chiqarilgan bo'lishi shart — hozirgi prod image'da `scripts/` yo'q.
>
> **Eslatma:** `/opt/f2` — staging, klinika (production) esa **`/opt/f2/zyron`** da joylashgan. Haqiqiy `.xlsx`/`.csv` fayl **faqat** shu ketma-ketlik bilan production'ga yuklanadi va importdan keyin darhol o'chiriladi. Faylni `/opt/f2/`, `/opt/f2/src/` yoki `/opt/f2/zyron/` ichiga qo'ymang.

**2-bo'limni ustoz o'zining admin foydalanuvchisi bilan bajaradi.** (`f2deploy` kalitlari faqat deploy skriptlarini ishga tushiradigan qilib cheklangan — ular orqali `scp` ishlamaydi.)

### 2.1 Tayyorgarlik va backup (majburiy)

```bash
# Production serverda (admin foydalanuvchi bilan: avval backup olinadi)
sudo -u f2deploy /opt/f2/zyron/backup.sh preimport
tail -n 20 /opt/f2/logs/zyron-backup.log

# Vaqtinchalik yopiq papka (faqat egasiga o'qish/yozish)
install -d -m 700 /tmp/f2-import
```

### 2.2 Fayllarni xavfsiz yuklash (`scp`)

Ustozning kompyuteridan (admin foydalanuvchi bilan `/tmp/f2-import/` ga — `f2deploy` orqali `scp` ishlamaydi):

```bash
scp services.xlsx staff.xlsx patients.xlsx <admin-user>@<prod-server>:/tmp/f2-import/
```

Serverda (admin foydalanuvchi bilan) ruxsatlarni yopib, **klinika (`f2-zyron-backend-1`)** konteyneriga nusxalash (`.env` `f2deploy` ga tegishli va `600` huquqli bo'lgani uchun `docker compose` emas, to'g'ridan-to'g'ri konteyner nomi ishlatiladi):

```bash
chmod 600 /tmp/f2-import/*
CONTAINER=f2-zyron-backend-1

docker exec -i "$CONTAINER" sh -c "mkdir -p /tmp/f2-import && chmod 700 /tmp/f2-import"
for f in /tmp/f2-import/*.xlsx /tmp/f2-import/*.csv; do
  [ -f "$f" ] && docker cp "$f" "$CONTAINER:/tmp/f2-import/$(basename "$f")"
done
```

### 2.3 Ustun nomlarini tekshirish (kerak bo'lsa)

Agar klinika fayli ustun nomlari [`import-lib.ts`](../../backend/scripts/import-lib.ts) dagi `COLUMN_MAP` dan farq qilsa, avval `COLUMN_MAP` PR orqali yangilanadi va production deploy qilinadi.

Asosiy kutilgan nomlar:
- **`services`:** `categoryName`/`toifa`, `name`/`nomi`/`xizmat`, `price`/`narx`/`narxi`, `durationMin`/`davomiylik`/`daqiqa`, `code`/`kod`
- **`staff`:** `fullName`/`fio`/`ism`, `username`/`login`, `roles`/`role`/`rol`, `phone`/`telefon`, `specialty`/`mutaxassislik`, `color`/`rang`, `sharePercent`/`ulush`
- **`patients`:** `firstName`/`ism`, `lastName`/`familiya`, `middleName`/`otasiningIsmi`/`sharif`, `phone`/`telefon`, `phone2`/`telefon2`, `birthDate`/`tugilganSana`, `gender`/`jins`, `address`/`manzil`, `allergies`/`allergiya`, `note`/`izoh`

### 2.4 Quruq sinov (`--dry-run`) — hech narsa bazaga yozilmaydi

```bash
docker exec -i f2-zyron-backend-1 npm run import -- --type=services --file=/tmp/f2-import/services.xlsx --dry-run --errors-file=/tmp/f2-import/errors-services.csv
docker exec -i f2-zyron-backend-1 npm run import -- --type=staff    --file=/tmp/f2-import/staff.xlsx    --dry-run --errors-file=/tmp/f2-import/errors-staff.csv
docker exec -i f2-zyron-backend-1 npm run import -- --type=patients --file=/tmp/f2-import/patients.xlsx --dry-run --errors-file=/tmp/f2-import/errors-patients.csv
```

Agar xato qatorlar chiqsa, sabablarni ko'rish (ekranga bemor ma'lumotlari chiqishi mumkin — **chatga tashlamang**):

```bash
docker exec -i f2-zyron-backend-1 ls -la /tmp/f2-import/
docker exec -i f2-zyron-backend-1 head -n 30 /tmp/f2-import/errors-services.csv 2>/dev/null || true
docker exec -i f2-zyron-backend-1 head -n 30 /tmp/f2-import/errors-staff.csv    2>/dev/null || true
docker exec -i f2-zyron-backend-1 head -n 30 /tmp/f2-import/errors-patients.csv 2>/dev/null || true
```

Natijalar ma'qul bo'lgandagina 2.5-bosqichga o'tiladi.

### 2.5 Haqiqiy import (qat'iy tartibda)

```bash
# 1) Xizmatlar va toifalar
docker exec -i f2-zyron-backend-1 npm run import -- --type=services --file=/tmp/f2-import/services.xlsx --errors-file=/tmp/f2-import/errors-services.csv

# 2) Xodimlar (diqqat: vaqtinchalik parollar FAQAT SHU YERDA 1 marta chiqadi — xavfsiz joyga saqlang, chatga yozmang)
docker exec -i f2-zyron-backend-1 npm run import -- --type=staff --file=/tmp/f2-import/staff.xlsx --errors-file=/tmp/f2-import/errors-staff.csv

# 3) Bemorlar
docker exec -i f2-zyron-backend-1 npm run import -- --type=patients --file=/tmp/f2-import/patients.xlsx --errors-file=/tmp/f2-import/errors-patients.csv
```

> **Xodim parollari:** Har yangi xodimda `mustChangePassword = true` bo'ladi. Birinchi kirishda tizim parolni almashtirishni majburiy qiladi.

### 2.6 Tekshirish (sonlar va idempotentlik)

```bash
# Bazadagi umumiy sonlar
docker exec f2-zyron-db-1 psql -U f2 -d dental -c \
  'SELECT (SELECT count(*) FROM "ServiceCategory") AS categories,
          (SELECT count(*) FROM "Service") AS services,
          (SELECT count(*) FROM "User") AS users,
          (SELECT count(*) FROM "Patient") AS patients;'

# Dublikat yaratmasligini tekshirish (qayta --dry-run da hamma tur uchun yangi=0 chiqishi kerak)
docker exec -i f2-zyron-backend-1 npm run import -- --type=services --file=/tmp/f2-import/services.xlsx --dry-run --errors-file=/tmp/f2-import/errors-services-recheck.csv
docker exec -i f2-zyron-backend-1 npm run import -- --type=staff    --file=/tmp/f2-import/staff.xlsx    --dry-run --errors-file=/tmp/f2-import/errors-staff-recheck.csv
docker exec -i f2-zyron-backend-1 npm run import -- --type=patients --file=/tmp/f2-import/patients.xlsx --dry-run --errors-file=/tmp/f2-import/errors-patients-recheck.csv
```

### 2.7 Fayllarni butunlay o'chirish (majburiy!)

Import va rad etilgan qatorlar ro'yxati ko'rib chiqilgach, **konteynerdan ham, host serverdan ham** barcha fayllar o'chiriladi:

```bash
# Konteyner ichidan o'chirish
docker exec -i f2-zyron-backend-1 rm -rf /tmp/f2-import
docker exec -i f2-zyron-backend-1 ls /tmp/f2-import 2>&1 || true   # "No such file or directory" chiqishi kerak

# Host serverdan xavfsiz o'chirish
command -v shred >/dev/null && find /tmp/f2-import -type f -exec shred -u {} \; || true
rm -rf /tmp/f2-import
ls /tmp/f2-import 2>&1 || true   # "No such file or directory" chiqishi kerak
```

Shuningdek, ustozning o'z kompyuteridan hamda `/opt/f2/zyron` va `/opt/f2/src` ichida tasodifan nusxa qolmaganini tekshirish (`git status`).

---

## 3. Qabul mezonlari (T-61)

- [ ] Staging'da soxta namuna bilan `--dry-run` → import → qayta import (dublikat = 0) bajarildi va 1-bo'lim jadvali to'ldirildi
- [ ] PR `#108` `Deploy Production` orqali klinikaga (`/opt/f2/zyron`) chiqarilgan (prod image'da `scripts/` mavjud)
- [ ] Production'da importdan oldin `sudo -u f2deploy /opt/f2/zyron/backup.sh preimport` bilan backup olindi
- [ ] Production'da haqiqiy fayl bilan `--dry-run` → import → qayta tekshiruv (`yangi=0`) bajarildi
- [ ] Vaqtinchalik xodim parollari xavfsiz tarqatildi (`mustChangePassword = true`)
- [ ] Rad etilgan qatorlar sabablari klinika egasiga / Ilyosga yetkazildi
- [ ] Haqiqiy fayl konteyner va host serverdan o'chirildi (va repoda yo'q)
