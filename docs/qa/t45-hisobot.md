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

Tish formulasi frontend'da: `src/pages/patients/card/auditDiff.test.ts` va tish
komponentlari testlari mavjud (alohida yurgizilmadi).

---

## 2. Bajarilmagan: staging API tekshiruvi

`docs/qa/t45-api-check.mjs` yozildi (`node --check` ✅). Skript 4 rol bilan
(`admin`, `receptionist`, `cashier`, shifokor — sukut bo'yicha `dr_jasur`) tizimga
kiradi (parollar muhit o'zgaruvchilaridan olinadi, faylga yozilmaydi), `/auth/me`
orqali shifokor ID'sini oladi va ruxsat cheklovlarini staging'da tekshiradi:
`TC-MED-001`–`TC-MED-003`, `TC-MED-017`–`TC-MED-019` va fayl (`TC-MED-012`, `TC-MED-013`),
davolash rejasi tekshiruvlari. (Skriptdagi `MED-001`... yorliqlari — tekshiruv
tartib raqami, keys raqami emas.)

Hozircha yurgizilmadi: staging'da login `401 UNAUTHORIZED` qaytardi (4-bo'lim).

Yurgizish (parollar tayyor bo'lgach):

```powershell
$env:STAGING_ADMIN_PASSWORD="..."; $env:STAGING_RECEPTIONIST_PASSWORD="..."
$env:STAGING_CASHIER_PASSWORD="..."; $env:STAGING_DOCTOR_PASSWORD="..."
node Dental/docs/qa/t45-api-check.mjs
```

---

## 3. Bajarilmagan: brauzer (qo'lda) tekshiruvi

Staging'ga kira olmagani uchun quyidagilar qoldi (keyslar `keyslar/medical-cards.md`):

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

1. **Staging login 401.** `POST https://dental.84-46-252-77.sslip.io/api/auth/login`
   (`admin` + chatda berilgan parol) → `401`. Staging `/api/health` → `{"status":"ok","db":"ok"}`.
   Ya'ni staging ishlayapti, lekin berilgan parollar staging'niki emas (yoki o'zgargan).
   Kerak: staging'ning amaldagi parollari (yoki yangi test foydalanuvchisi).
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
