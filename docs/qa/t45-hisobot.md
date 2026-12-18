# T-45 — Tibbiy karta testlari: hisobot (chala)

Sana: 16.12.2026 · Shoxa: `feature/T-45-tibbiy-karta-testlari` (asos: `main` = `f9f0eb7`) · Mas'ul: Diyorbek (QA)

Maqsad: T-37 (tish formulasi), T-38 (tashrif), T-40 (fayllar) va T-45 (tibbiy karta,
allergiya, rollar) bo'yicha avtomatik va qo'lda tekshiruvlar. Keyslar:
`docs/qa/keyslar/medical-cards.md`. API skripti: `docs/qa/t45-api-check.mjs`.

Holat: **to'liq emas** — 1-bo'lim (avtomatik testlar) bajarildi, 2-bo'lim (staging API
va brauzer) staging parollari ishlamagani uchun to'xtab qoldi (4-bo'limga qarang).

---

## 1. Bajarilgan: avtomatik testlar (16.12, lokal, `main` asosida)

### Backend — birlik (unit) testlar

`cd Dental/backend; npx vitest run src/visits src/treatment-plans src/dental-chart src/auth/medical-access.service.spec.ts src/files`

| Fayl | Testlar | Natija |
| --- | :---: | :---: |
| `src/dental-chart/dental-chart.service.spec.ts` | 6 | ✅ |
| `src/dental-chart/fdi.spec.ts` (FDI tish raqamlari) | 11 | ✅ |
| `src/visits/visits.service.spec.ts` | 9 | ✅ |
| `src/treatment-plans/treatment-plans.service.spec.ts` | 8 | ✅ |
| `src/auth/medical-access.service.spec.ts` | 5 | ✅ |
| `src/files/file-type.spec.ts` | 3 | ✅ |
| **Jami** | **42** | ✅ |

### Backend — e2e testlar

`cd Dental/backend; npx vitest run --config ./vitest.config.e2e.ts test/dental-chart.e2e-spec.ts test/files.e2e-spec.ts test/rbac.e2e-spec.ts`

| Fayl | Nima tekshiradi | Testlar | Natija |
| --- | --- | :---: | :---: |
| `test/dental-chart.e2e-spec.ts` | T-37: 32 doimiy + 20 sut tishi, noto'g'ri raqam → 400, tashrifda tish bilan/xizmat qo'shish, tishsiz tashrif, tashrifni yakunlash, ruxsat matritsasi (shifokor faqat o'z bemori) | 13 | ✅ |
| `test/files.e2e-spec.ts` | T-40: fayl turi (`415`), hajm (`413`), filtr, o'chirish | 5 | ✅ |
| `test/rbac.e2e-spec.ts` | Rol cheklovlari (registrator/kassir tibbiy API'ga kira olmaydi) | 18 | ✅ |

### Frontend — birlik testlar

`cd Dental/frontend; npx vitest run src/app/menu.test.ts src/app/routes.test.ts src/api/patients.test.ts`

| Fayl | Nima tekshiradi | Testlar | Natija |
| --- | --- | :---: | :---: |
| `src/app/menu.test.ts` | Rolga qarab menyu: registrator/kassirda tibbiy bo'limlar yo'q | 9 | ✅ |
| `src/app/routes.test.ts` | Tibbiy marshrutlar rollar bo'yicha himoyalangan | 2 | ✅ |
| `src/api/patients.test.ts` | Bemor API chaqiruvlari | 4 | ✅ |

Ruxsat keyslari birlik va e2e testlarda qoplangan
(`medical-access.service.spec.ts`, `dental-chart.e2e-spec.ts`, `rbac.e2e-spec.ts`):
- `TC-MED-017` — registrator `GET /api/visits/:id` → `403 FORBIDDEN`.
- `TC-MED-018` — shifokor boshqa shifokorning tashrifini ochsa → `403 FORBIDDEN`.

Tish formulasi frontend'da (18.12 da alohida yurgizildi):

`cd Dental/frontend; npx vitest run src/pages/patients/card`

| Fayl | Nima tekshiradi | Testlar | Natija |
| --- | --- | :---: | :---: |
| `src/pages/patients/card/auditDiff.test.ts` | Tish kartasi tarixidagi o'zgarishlar matni (audit diff) | 3 | ✅ |

Frontend'da tish komponentlarining alohida test fayli yo'q — ular brauzerda
tekshiriladi (3-bo'lim).

---

## 2. Staging API tekshiruvi (skript tayyor, yurgizilishi kutilmoqda)

`docs/qa/t45-api-check.mjs` (18.12 da yangilandi, `node --check` ✅).

Skript 4 foydalanuvchi bilan kiradi: `admin`, `receptionist`, `cashier`, `dr_jasur`
(parollar faqat muhit o'zgaruvchilaridan: `STAGING_ADMIN_PASSWORD`,
`STAGING_RECEPTIONIST_PASSWORD`, `STAGING_CASHIER_PASSWORD`, `STAGING_DOCTOR_PASSWORD`;
faylga yozilmaydi). Foydalanuvchi nomlari `backend/prisma/seed.ts` dagi seed bilan bir xil.

Nima tekshiriladi:

| Skript yorlig'i | Nima | Keys |
| --- | --- | --- |
| `MED-001`–`MED-005` | Tish formulasi: tokensiz 401, registrator/kassir 403, admin 200, tish tarixi 200, 19-tish → 400, admin tish yozmaydi 403 | `TC-MED-001`–`TC-MED-003`, `TC-MED-017` |
| `MED-006`–`MED-010` | Tashriflar: registrator/kassir 403, admin 200, shifokor o'zga tashrifni ko'rmaydi 403, kassirning hisobida tibbiy maydon yo'q | `TC-MED-017`–`TC-MED-019` |
| `MED-011`–`MED-014` | Davolash rejasi: registrator/kassir 403, admin 200, admin reja tuzmaydi 403, yo'q reja 404 | `TC-MED-010`, `TC-MED-017` |
| `MED-015`–`MED-019` | Fayllar: tokensiz 401, registrator/kassir 403, admin ro'yxati 200, `.exe` → 415, katta fayl → 413, o'zga bemorga fayl → 403 | `TC-MED-011`–`TC-MED-015` |

Eslatmalar:
- **Login chegarasi (429).** `/api/auth/login` ga juda ko'p urinish yuborilsa `429`
  qaytaradi. 18.12 kuni 19:16–19:22 da skript 4 ta login'ni parallel yuborgani uchun
  bir necha marta 429 olgan, oxirida `401 INVALID_CREDENTIALS` chiqqan — o'sha paytda
  chatda berilgan parollar staging'niki emas edi (4-bo'lim).
  18.12 da skript tuzatildi: login'lar endi **ketma-ket** (orada 1.5 s pauza), 429 kelsa
  server aytgan `Retry-After` (bo'lmasa 35 s) kutib qayta uriniladi.
- **Yangi: login sinovi (`STAGING_LOGIN_ONLY=1`).** Faqat parollarni tekshiradi:
  qaysi rol kirdi (200 + `roles`), qaysi biri 401 va qaysi parol berilmaganini aytadi.
  Parolni bittadan ham berish mumkin. 18.12 da soxta parol bilan sinovdan o'tkazildi:
  skript `FAIL | login admin | 401 INVALID_CREDENTIALS` deb to'g'ri javob berdi.

  ```powershell
  $env:STAGING_LOGIN_ONLY="1"; $env:STAGING_ADMIN_PASSWORD="..."
  node docs/qa/t45-api-check.mjs
  ```
- **Katta fayl (`MED-018`).** Backend limiti `MAX_UPLOAD_MB`, sukut bo'yicha 15 MB
  (`backend/src/config/env.schema.ts`, `files.module.ts`). Keys `TC-MED-013`:
  "16 MB dan katta fayl → 413 FILE_TOO_LARGE". Shuning uchun skript avval 16 MB, agar u
  qabul qilinsa 32 MB va 64 MB yuborib, staging'dagi haqiqiy chegarani topadi.
- **O'zga bemor (`MED-019`).** Shifokorga tegishli bo'lmagan bemor topilib, unga fayl
  yuklash 403 qaytarishi kutiladi (shifokor uning tish kartasini ko'ra olmasa — begona).
- **Tozalash.** Test uchun yuklangan fayllar (`201` qaytarganlar) oxirida admin orqali
  `DELETE /api/files/:id` bilan o'chiriladi.
- **Rol maydoni.** `/api/auth/me` `role` emas, `roles` (massiv) maydonini qaytaradi
  (`MeDto`). Skript faqat `id` dan foydalanadi — xato emas.

Hozircha to'liq yurgizilmadi: 18.12 da staging parollari chatda yo'q (muhitda `STAGING_*`
o'zgaruvchilari berilmagan). Natijalar jadvali (har key: o'tdi/o'tmadi) parollar
berilgach to'ldiriladi. Avval `STAGING_LOGIN_ONLY=1` bilan har bir parolni bittadan
sinash tavsiya etiladi — noto'g'ri parol darhol ko'rinadi.

Yurgizish:

```powershell
$env:STAGING_ADMIN_PASSWORD="..."; $env:STAGING_RECEPTIONIST_PASSWORD="..."
$env:STAGING_CASHIER_PASSWORD="..."; $env:STAGING_DOCTOR_PASSWORD="..."
node Dental/docs/qa/t45-api-check.mjs
```

---

## 3. Bajarilmagan: brauzer (qo'lda) tekshiruvi

Staging'ga kira olmagani uchun quyidagilar qoldi (keyslar `keyslar/medical-cards.md`).
Brauzer tekshiruvi uchun repo ildizidagi `_navi_proxy.mjs` (vaqtinchalik, commit'ga
kirmaydi) staging'ni `localhost:8787` da ochadi:

| # | Tekshiruv | Keyslar |
| --- | --- | --- |
| 1 | Tibbiy karta: tish formulasi chizilishi (32 doimiy + 20 sut tishi), tish holati ranglari, tarix | `TC-MED-001`–`TC-MED-003` |
| 2 | Tashrif boshlash va xizmat qo'shish (tish bilan / tishsiz), xizmatni o'chirish | `TC-MED-004`, `TC-MED-005` |
| 3 | Tashrifni tashxis yozmasdan yakunlash | `TC-MED-006` |
| 4 | Allergiya: bemor kartasida kiritish va tashrif sahifasida ogohlantirish | `TC-MED-016` (ogohlantirish kodi: `VisitPage.tsx:206`) |
| 5 | Registrator va kassirda tibbiy tablar/tugmalar ko'rinmasligi | `TC-MED-017` |
| 6 | Fayl yuklash (rentgen/foto) va tizimdan chiqqandan keyin URL → 401 | `TC-MED-011`–`TC-MED-015` |
| 7 | Shifokor boshqa shifokor tashrifini brauzerda ochishi → 403 sahifa | `TC-MED-018` |

---

## 4. To'siq (bloklovchi)

1. **Staging login 401 → tuzatildi, qayta yurgizish kerak.** 18.12 da
   `POST https://dental.84-46-252-77.sslip.io/api/auth/login` chatda berilgan parollar bilan
   `401 INVALID_CREDENTIALS` qaytargan (staging `/api/health` esa `{"status":"ok","db":"ok"}`).
   Foydalanuvchi nomlari to'g'ri: `admin`, `receptionist`, `cashier`, `dr_jasur`
   (`backend/prisma/seed.ts`). 18.12 dan keyin staging parollari to'g'rilandi va login
   ishlayapti, lekin yangi parollar Navi muhitida yo'q (`STAGING_*` o'zgaruvchilari va
   `.env` fayllarda topilmadi).
   Kerak: 4 ta parolni chatga yuborish (yoki skriptni o'zi yurgizib natijani yuborish).
2. **Lokal backend.** `Dental/backend` da `.env` yo'q, PostgreSQL 5432 portda tinglamaydi —
   lokal API ko'tarilmaydi. Loki proxy (`_navi_proxy.mjs`, 8787) faqat staging'ga ulaydi.

Automatik testlar (1-bo'lim) esa lokal ishlaydi, chunki e2e testlar test konfiguratsiyasidagi
o'z bazasidan foydalanadi.

---

## 5. Xatolar (GitHub issue)

Hozircha **yangi xato topilmadi**: birlik va e2e testlarning barchasi yashil.
T-35 dagi kuzatuvlar allaqachon yopilgan (`#58`) yoki ochiq UI review issue'lari
sifatida turadi (`#62`–`#66`). Staging API va brauzer tekshiruvida xato chiqsa,
har biri uchun alohida issue ochiladi (sarlavha: `[QA][T-45] ...`, belgi: `bug`).
