# T-54 — To'lov va hisobotlar: staging API regressi natijalari

- **Sana:** 19.12.2026
- **Muhit:** staging backend (`/api`), seed qilingan 4 rol
- **Skript:** `docs/qa/t54-api-check.mjs`
- **Keyslar:** `docs/qa/keyslar/payments.md`
- **Natija:** `Jami: 57 tekshiruv, PASS 57, FAIL 0` + 1 ta yangi topilma

## Ishga tushirish

PowerShell'da parollarni muhit o'zgaruvchisida (env) berib ishga tushiriladi
(parollar faylga yozilmaydi):

```powershell
$env:STAGING_ADMIN_PASSWORD='...'
$env:STAGING_RECEPTIONIST_PASSWORD='...'
$env:STAGING_CASHIER_PASSWORD='...'
$env:STAGING_DOCTOR_USERNAME='...'
$env:STAGING_DOCTOR_PASSWORD='...'
node docs/qa/t54-api-check.mjs
```

Diqqat: skript staging'da **haqiqiy** bemor, tashrif va to'lovlar yaratadi.

## Qamrov va natijalar

| Blok | Tekshiruvlar | Natija |
| --- | --- | --- |
| Rol matritsasi (anonim, registrator, shifokor, kassir, admin) | 401/403 | PASS |
| Tashrif yaratish → tashxis → yakunlash | PAY-001..010 | PASS |
| Chegirma (chegara, sabab, rol) | PAY-011..016 | PASS |
| To'lov turlari, qarzni qaytarish, qisman to'lov | PAY-017..023, 033 | PASS |
| Kunlik hisobot: JSON, shifokor kesimi, xlsx | PAY-024..025, 028 | PASS |
| Excel yuklab olish (`format=xlsx`) | PAY-025 | PASS |

Skriptdagi 3 ta kutilmagan holat (backend hujjatiga moslashtirildi):

1. `POST /visits/:id/discount` **201** qaytaradi (NestJS `@Post` standarti) — test
   200 kutgan edi, endi 200 yoki 201 qabul qilinadi.
2. Backendda `GET /doctors/:id/free-slots` yo'q (api.md'da "ixtiyoriy") — bo'sh
   vaqt shifokor ish jadvalidan hisoblanadi.
3. Hisobot CSV emas, **xlsx** beradi (`format=xlsx`) — teskari tekshiruv shunga
   o'zgartirildi.

## Avtomatik testlar (lokal, 19.12)

| Buyruq | Natija |
| --- | --- |
| backend `npm run typecheck` | PASS (0 xato) |
| backend `npm run lint` | PASS — 0 warning, 0 error (164 fayl) |
| backend `npm test` | PASS — 26 fayl, 177 test |
| backend `npm run build` | PASS |
| frontend `npm run lint` | PASS |
| frontend `npm run typecheck` | PASS |
| frontend `npm test` | PASS — 13 fayl, 160 test |
| frontend `npm run build` | PASS (ogohlantirish: asosiy chunk 1.18 MB > 500 kB) |

**E2E (`npm run test:e2e`) lokalda ishlamadi:** bu kompyuterda PostgreSQL
(`localhost:5432/f2`) va Docker yo'q. E2E'lar GitHub Actions `ci.yml` da
PostgreSQL xizmati bilan ishlaydi — push qilingan
`feature/T-54-toliq-regress` branch'idagi CI natijasi bilan tekshiriladi.

## Yangi topilma

| # | Keys | Modul | Daraja | Tavsif | Holat |
| --- | --- | --- | --- | --- | --- |
| 3 | TC-PAY-014 | Chegirma | Past | Faqat bo'sh joylardan iborat sabab (`"   "`) qabul qilinadi: `DiscountDto.reason` da `@MinLength(3)` bor, lekin `trim()` dan keyin bo'shligi tekshirilmaydi. Natijada sababsiz chegirma saqlanadi. | Ochiq |

Xuddi shu zaiflik `RefundDto.reason` da ham bor (qaytarish sababi ham
`"   "` bilan o'tadi) — tuzatishda ikkala DTO'ni birga yopish kerak.

Tavsiya (backend): `reason` ni tekshirishdan oldin `trim()` qilish
(masalan `@Transform(({ value }) => value?.trim())`) yoki servisida
`if (!dto.reason?.trim()) throw new BadRequestException(...)`.

## 7. Pilotga tayyormi?

### 7.1 Rol matritsasi — brauzer regressi (20.12.2026)

Usul: lokal Vite dev serveri (`http://localhost:5173`) staging backendiga proksi
qilib ishlatildi (`API_PROXY_TARGET=https://dental.84-46-252-77.sslip.io`).
Har bir rol qaytadan login qilinib, kirish sahifasi, menyu va **ruxsatsiz
manzilga to'g'ridan-to'g'ri o'tish** tekshirildi.

| Rol | Kirgandan keyin | Menyudagi bo'limlar | Yopiq manzilga urinish |
| --- | --- | --- | --- |
| admin | `/dashboard` | 9 ta (Bosh sahifa, Qabul taqvimi, Bugungi navbat, Bemorlar, Kassa, Hisobotlar, Xizmatlar va narxlar, Xodimlar, Kreslolar) | `/cashier`, `/reports` — ochiq (kutilganidek) |
| receptionist | `/calendar` | 4 ta (Qabul taqvimi, Bugungi navbat, Bemorlar, Xizmatlar va narxlar) | `/cashier` → «Bu bo'limga ruxsatingiz yo'q» |
| cashier | `/cashier` | 4 ta (Bemorlar, Kassa, Hisobotlar, Xizmatlar va narxlar) | `/reports` ochiq; `/calendar` → ruxsat yo'q |
| dr_jasur (shifokor) | `/doctor` | 4 ta (Qabul taqvimi, Shifokor ish stoli, Bemorlar, Xizmatlar va narxlar) | `/cashier`, `/reports` → ruxsat yo'q |

Xulosa: 4 rol uchun ham rol bo'yicha bosh sahifa, menyu va marshrut himoyasi
kutilganidek ishlaydi. Ruxsatsiz manzilga o'tilganda sahifa ochilmaydi va
«Bosh sahifaga» tugmasi ko'rsatiladi (ma'lumot sizib chiqmaydi).

### 7.2 Hisobot raqamlari (qo'lda tekshiruv)

- Kunlik jadval (19.12.2026): Naqd 67 500 + Karta 67 500 + O'tkazma 168 750
  − Qaytarilgan 33 750 = **Sof tushum 270 000 so'm**, `Jami` qatori bilan mos;
  to'lovlar soni 6.
- Qarzdorlar varag'i: 1 bemor, 135 000 so'm — kassirning «Qarzdorlar»
  ko'rinishidagi summa bilan bir xil.
- 23:50 kuni chegarasi: `reports.service.ts` sanani `AT TIME ZONE 'Asia/Tashkent'`
  bilan hisoblaydi, `backend/test/reports.integration.mjs` 23:30/23:40/23:50
  (kiradi) va 00:10/00:20 (kirmaydi) holatlarini CI'da tekshiradi.

### 7.3 Moslashuv (layout)

- 390 px (telefon): Hisobotlar sahifasida gorizontal siljish yo'q
  (`scrollWidth` 375 < 390), jadval o'z ichida aylanadi, menyu gamburger
  tugmasiga yig'iladi.
- **1024×768 (planshet) — kod darajasida tekshirildi (20.12.2026):**
  - `MainLayout.tsx:29` — `narrow = !screens.xl`, ya'ni 1200 px dan tor ekranda
    yon menyu avtomatik yig'iladi (80 px), kontentga ~940 px qoladi.
  - Kassa: `CashierPage.tsx` — kartalar `Col xs=12 md=8 xl=4` (1024 px da
    qatoriga 3 ta), jadvallar `scroll={{ x: 800 }}` va `760` — kenglik
    sig'masa jadval o'z ichida aylanadi, sahifa emas.
  - Hisobotlar / bemor kartasi / tashrif: barcha jadvallar
    `scroll={{ x: 'max-content' }}` (ReportsPage, VisitsTab, PlansTab,
    PatientBalance), katalog va navbat panellari `useTablet()` bilan
    100% kenglikka o'tadi.
  - Vizual tasdiq (20.12.2026, staging): Brauzerda 1024×768 rejimida
    Kassa va Hisobotlar sahifalari ko'rib chiqildi. Butun sahifa bo'ylab
    gorizontal siljish yo'q, jadvallar o'z konteyneri ichida kutilgandek
    gorizontal aylanadi (`scroll={{ x: 'max-content' }}`). **PASS.**

### 7.4 Shifokor izolyatsiyasi (403) — staging (20.12.2026)

Skript: `docs/qa/t54-doctor-403.mjs`, natija: `docs/qa/t54-doctor-403-natija.txt`.
Namuna: `dr_jasur` (id=4) bemori — appointment 51, visit 2, patient 6.
Ikkinchi shifokor `dr_nodira` (id=5) shu tashrifga kira oladimi — tekshirildi.

| Keys | So'rov | Natija |
| --- | --- | --- |
| TC-MED-018 | `GET /visits/2` (begona tashrif) | PASS — 403 |
| TC-MED-018 | `PATCH /visits/2` | PASS — 403 |
| TC-MED-018 | `POST /visits/2/complete` | PASS — 403 |
| TC-MED-019 | `GET /visits/2/bill` (kassa hisobi) | PASS — 403 |
| TC-MED-014 | `GET /patients/6/teeth` (begona bemor) | PASS — 403 |
| TC-MED-018 | `GET /visits` (qabullar ro'yxati) | PASS — begona qabul ko'rinmaydi |

**Jami: 6 tekshiruv, PASS 6, FAIL 0.** Shifokor faqat o'z bemorlarini ko'radi
va o'zgartira oladi.

### 7.5 Ochiq risklar

| Risk | Daraja | Holat |
| --- | --- | --- |
| PAY-014: bo'sh joyli chegirma/qaytarish sababi (`"   "`) | Past | **Issue #75 ochildi** (20.12, `docs/qa/t54-pay-014-issue.md`) |
| E2E faqat GitHub Actions CI'da ishlaydi (lokalda Postgres/Docker yo'q) | O'rtacha | **Yopildi** — CI yashil (21.12.2026, PR #74): backend lint/typecheck, unit 177, e2e 93, build; frontend lint, build |
| Frontend asosiy chunk 1.18 MB (> 500 kB ogohlantirish) | Past | Funksiyaga ta'sir yo'q, keyingi optimizatsiya |
| 1024×768 planshet ko'rinishi | Past | **Yopildi** — 7.3: sahifada siljish yo'q, jadvallar o'z ichida aylanadi (20.12, PASS) |
| Ikkinchi shifokor (`dr_nodira`) boshqa shifokor tashrifiga 403 | Past | **Yopildi** — 6/6 PASS (20.12, 7.4) |

### 7.6 Xulosa

**Pilotga tayyor.** To'lov, chegirma, qaytarish va hisobot oqimlari API
darajasida 57/57 tekshiruvdan o'tdi, shifokor izolyatsiyasi 6/6 PASS, avtomatik
testlar (backend 177, frontend 160) va lint/typecheck/build yashil, 4 rol uchun
brauzer regressi va 1024×768 planshet ko'rinishi o'tdi (PASS). CI PR #74 da
yashil (21.12.2026): backend lint, typecheck, unit 177, e2e 93, build; frontend
lint, build.

PAY-014 uchun GitHub'da issue #75 ochildi (`docs/qa/t54-pay-014-issue.md`
asosida). Bo'sh joyli sabab audit uchun muhim, lekin pilotga to'sqinlik
qilmaydi — keyingi sprintda tuzatiladi.
