# GitHub issue matni — TC-PAY-014 (chegirma sababi bo'sh joy)

> GitHub'da **Issues → New issue → Bug haqida xabar** ni tanlab, quyidagi
> maydonlarni to'ldirasiz. Sarlavha: `[BUG] Chegirma sababi faqat bo'sh
> joylardan iborat bo'lsa ham qabul qilinadi`.

**Qisqacha tavsif:**
`POST /api/visits/:id/discount` da `reason` faqat bo'sh joylardan (`"   "`)
iborat bo'lsa ham `201` bilan qabul qilinadi va sababsiz chegirma saqlanadi.
`DiscountDto.reason` da `@MinLength(3)` bor, lekin qiymat `trim()` qilinmaydi,
shuning uchun 3 ta probel validatsiyadan o'tib ketadi.

**Muhit:** staging

**Rol:** CASHIER (ADMIN bilan ham takrorlanadi)

**Jiddiylik:** past

**Qadamlar:**
1. `CASHIER` bilan login qilish.
2. `COMPLETED` tashrif yaratish (`subtotal = 500 000`, to'lov yo'q).
3. `POST /api/visits/:id/discount` yuborish:
   `{ "amount": 50000, "reason": "   " }`.
4. Javob statusi va tashrif `discountReason` ni tekshirish.

**Kutilgan natija:**
`400 VALIDATION_ERROR` (sabab bo'sh — chegirma qo'llanmaydi), `total` o'zgarmaydi.

**Haqiqiy natija:**
`201 Created`, `total = 450 000`, bazada sabab `"   "` bo'lib saqlanadi.

**Skrinshot yoki log:**
`docs/qa/t54-hisobot.md` — "Yangi topilma" bo'limi;
skript: `docs/qa/t54-api-check.mjs` (`TC-PAY-014`).

**Tavsiya (backend):**
`reason` ni tekshirishdan oldin `trim()` qilish, masalan
`@Transform(({ value }) => typeof value === 'string' ? value.trim() : value)`
yoki servisda `if (!dto.reason?.trim()) throw new BadRequestException(...)`.

**Qo'shimcha kuzatuv:** xuddi shu naqsh `RefundDto.reason` da ham bor
(`backend/src/payments/dto/payment.dto.ts`, 188 va 197-qatorlar) — qaytarish
sababi ham `"   "` bilan o'tishi mumkin. Ikkalasini birga tuzatish tavsiya
etiladi.
