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

## Yangi topilma

| # | Keys | Modul | Daraja | Tavsif | Holat |
| --- | --- | --- | --- | --- | --- |
| 3 | TC-PAY-014 | Chegirma | Past | Faqat bo'sh joylardan iborat sabab (`"   "`) qabul qilinadi: `DiscountDto.reason` da `@MinLength(3)` bor, lekin `trim()` dan keyin bo'shligi tekshirilmaydi. Natijada sababsiz chegirma saqlanadi. | Ochiq |

Tavsiya (backend): `reason` ni tekshirishdan oldin `trim()` qilish
(masalan `@Transform(({ value }) => value?.trim())`) yoki servisida
`if (!dto.reason?.trim()) throw new BadRequestException(...)`.
