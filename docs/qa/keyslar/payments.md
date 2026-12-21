# Test-keyslar: To'lov, chegirma, qaytarish va hisobotlar (`payments`, `reports`)

Manba: [docs/api.md](../../api.md) (4.11, 4.12-bo'limlar), [docs/arxitektura.md](../../arxitektura.md) (7.3, 7.4, 7.7, 9-bo'limlar), [docs/tz/shoxjahon-backend-1.md](../../tz/shoxjahon-backend-1.md) (T-47), [docs/tz/diyorbek-qa-devops.md](../../tz/diyorbek-qa-devops.md) (T-54).

Asosiy qoidalar: `total = subtotal − chegirma`; `to'langan = Σ PAYMENT − Σ REFUND`; `qarz = total − to'langan`. Qarz bazada saqlanmaydi, har safar hisoblanadi.

| ID | Sarlavha | Rol | Oldingi shart | Qadamlar | Kutilgan natija | Ustuvorlik |
| --- | --- | --- | --- | --- | --- | --- |
| `TC-PAY-001` | To'liq to'lov | `CASHIER` | `COMPLETED` tashrif, `total = 500 000` | 1. `/cashier` da tashrifni tanlash<br>2. Summa `500 000`, usul `CASH`<br>3. "To'lash" bosish | `201`, qarz `0`, tashrif kassa navbatidan chiqadi | Kritik |
| `TC-PAY-002` | Qisman to'lov | `CASHIER` | `total = 500 000` | 1. `200 000` to'lash | Qarz `300 000`, tashrif navbatda qoladi | Kritik |
| `TC-PAY-003` | Ikki qismda to'lov | `CASHIER` | `TC-PAY-002` bajarilgan | 1. Qolgan `300 000` ni to'lash | Qarz `0`, ikkita `PAYMENT` yozuvi | Kritik |
| `TC-PAY-004` | Qarzdan katta summa | `CASHIER` | Qarz `300 000` | 1. `300 001` yoki `500 000` yuborish (`POST /api/payments`) | `422 PAYMENT_EXCEEDS_DEBT`, yangi yozuv yo'q | Kritik |
| `TC-PAY-005` | Nol yoki manfiy summa | `CASHIER` | Qarz bor | 1. `amount: 0`, `-1000` yuborish | `400 VALIDATION_ERROR` | Yuqori |
| `TC-PAY-006` | `Idempotency-Key` yo'q | `CASHIER` | Qarz bor | 1. Sarlavhasiz `POST /api/payments` | `400`, to'lov yaratilmaydi | Yuqori |
| `TC-PAY-007` | Bir xil kalit bilan ikki so'rov | `CASHIER` | Qarz `500 000` | 1. Bir xil UUID bilan `200 000` ikki marta yuborish<br>2. O'sha kalitni boshqa summa yoki tashrif bilan yuborish | 1: bitta `PAYMENT` (birinchisi `201`, ikkinchisi `200` va avvalgi to'lov), qarz `300 000`<br>2: `409 CONFLICT` | Kritik |
| `TC-PAY-008` | Ikki marta bosish (UI) | `CASHIER` | To'lov oynasi ochiq | 1. "To'lash" tugmasini tez ikki marta bosish | Bitta to'lov; tugma so'rov davomida bloklanadi | Kritik |
| `TC-PAY-009` | Ikki kassir bir vaqtda | `CASHIER` × 2 | Qarz `500 000` | 1. Ikki brauzerda bir vaqtda `400 000` dan to'lash | Bittasi o'tadi, ikkinchisiga `422 PAYMENT_EXCEEDS_DEBT`; qarz manfiy bo'lmaydi | Kritik |
| `TC-PAY-010` | `OPEN` yoki bekor qilingan tashrifga to'lov | `CASHIER` | Tashrif `OPEN` / qabul `CANCELLED` | 1. `POST /api/payments` bilan urinish | `422` (tashrif yakunlanmagan), yozuv yo'q | Yuqori |
| `TC-PAY-011` | Kassir chegirmasi 10% ichida | `CASHIER` | `subtotal = 500 000`, to'lov yo'q | 1. `POST /api/visits/:id/discount` `{ amount: 50 000, reason: "..." }` | `200`, `total = 450 000`, qarz `450 000` | Kritik |
| `TC-PAY-012` | Kassir 10% dan katta chegirma | `CASHIER` | `subtotal = 500 000` | 1. `50 001` chegirma so'rash | `422 DISCOUNT_NOT_ALLOWED`, `total` o'zgarmaydi | Kritik |
| `TC-PAY-013` | ADMIN cheksiz chegirma | `ADMIN` | `subtotal = 500 000` | 1. `150 000` chegirma, sabab bilan | `200`, `total = 350 000` | Yuqori |
| `TC-PAY-014` | Sababsiz chegirma | `CASHIER`, `ADMIN` | To'lov yo'q | 1. `reason` bo'sh yuborish | `400 VALIDATION_ERROR` | Yuqori |
| `TC-PAY-015` | To'lovdan keyin chegirma | `ADMIN` | Tashrifga qisman to'lov qilingan | 1. Chegirma qo'llashga urinish | `422 DISCOUNT_NOT_ALLOWED`, `total` o'zgarmaydi | Yuqori |
| `TC-PAY-016` | Chegirma `subtotal`dan katta | `ADMIN` | `subtotal = 500 000` | 1. `600 000` chegirma | `422`, `total` manfiy bo'lmaydi | Yuqori |
| `TC-PAY-017` | ADMIN qisman qaytarish | `ADMIN` | `500 000` to'langan | 1. `POST /api/payments/:id/refund` `{ amount: 100 000, reason }` | `201`, `type: REFUND`; qarz `100 000` ga qaytadi | Kritik |
| `TC-PAY-018` | Kassir qaytara olmaydi | `CASHIER` | To'lov bor | 1. `POST /api/payments/:id/refund` | `403 FORBIDDEN` | Kritik |
| `TC-PAY-019` | Qaytarish asl to'lovdan oshsa | `ADMIN` | `500 000` to'langan, `100 000` qaytarilgan | 1. Yana `400 001` qaytarishga urinish | `422`; jami qaytarilgan ≤ asl to'lov | Kritik |
| `TC-PAY-020` | Qaytarish usuli va sababi | `ADMIN` | `CARD` bilan to'langan | 1. Usulni `CASH` qilib yuborish<br>2. Sababsiz yuborish | 1: usul asl to'lovnikida qoladi yoki rad etiladi; 2: `400 VALIDATION_ERROR` | Yuqori |
| `TC-PAY-021` | To'lovni o'chirish/tahrirlash yo'q | `ADMIN` | To'lov yaratilgan | 1. `PATCH /api/payments/:id`, `DELETE /api/payments/:id` | `404`/`405` — endpoint mavjud emas; to'lov o'zgarmaydi | Kritik |
| `TC-PAY-022` | Chek | `CASHIER` | To'lov qilingan | 1. `GET /api/payments/:id/receipt` | `receiptNo` 6 xonali (`000123`), klinika nomi va telefoni, summa va usul to'g'ri | Yuqori |
| `TC-PAY-023` | Kassa jurnali va usullar jami | `CASHIER`, `ADMIN` | Davrda `CASH`, `CARD`, `REFUND` bor | 1. `GET /api/payments?from=&to=`<br>2. `method=CASH` filtri<br>3. `cashierId` filtri | Ro'yxat davr bilan cheklanadi; `totals` usullar va `net` bilan qo'lda hisobga mos | Yuqori |
| `TC-PAY-024` | Kun chegarasi `23:50` (Toshkent) | `CASHIER`, `ADMIN` | Tizim Toshkent vaqtida | 1. `23:50` (Toshkent) da to'lash<br>2. `00:10` (Toshkent) da to'lash<br>3. `GET /api/reports/summary?date=` ikkala kun uchun | `23:50` shu kunga, `00:10` indingi kunga kiradi (`19:00Z` chegarasi) | Kritik |
| `TC-PAY-025` | Kunlik daromad hisoboti | `ADMIN` | Bir necha kunda to'lov bor | 1. `GET /api/reports/daily-revenue?from=&to=`<br>2. `format=csv` | Har kun (to'lovsiz kunlar `0` bilan), `net = PAYMENT − REFUND`, CSV yuklanadi | Yuqori |
| `TC-PAY-026` | Shifokor ulushi hisoboti | `ADMIN` | 2 shifokorning yakunlangan tashrifi bor | 1. `GET /api/reports/doctors?from=&to=` | `billedShare` va `collectedShare` 7.4 formulasiga mos, `Math.floor` bilan yaxlitlangan | Yuqori |
| `TC-PAY-027` | Qarzdorlar hisoboti | `ADMIN`, `CASHIER` | Qarzi bor bemorlar | 1. `GET /api/reports/debtors`<br>2. `minDebt` bilan | Qarz bo'yicha kamayish tartibida; summa bemor kartasidagi qarz bilan bir xil | Yuqori |
| `TC-PAY-028` | Hisobotlarga rollar bo'yicha kirish | `CASHIER`, `RECEPTIONIST`, `DOCTOR` | Har rol bilan kirgan | 1. `GET /api/reports/summary`, `/daily-revenue`, `/doctors`, `/debtors` | `CASHIER` faqat `debtors` (`200`), qolgani `403`; `RECEPTIONIST`/`DOCTOR` hammasiga `403`; `/reports` menyusi faqat ADMIN'da | Kritik |
| `TC-PAY-029` | Bemor qarzi hamma joyda bir xil | `ADMIN`, `CASHIER` | Bemorda 2 ta qarzli tashrif | 1. Bemor kartasi, kassa navbati, `reports/summary.totalDebt`, `reports/debtors` dagi qarzni solishtirish | Hamma joyda bir xil summa (faqat `COMPLETED` tashriflar) | Kritik |
| `TC-PAY-030` | Pul amallari audit jurnalida | `ADMIN` | To'lov, chegirma, qaytarish qilingan | 1. Bemor kartasi "Jurnal" tabi yoki `AuditLog`ni tekshirish | Har amal uchun kim, qachon, summa va oldin/keyin qiymat yozilgan | Yuqori |
| `TC-PAY-031` | Kassir kassa sahifasida tibbiy ma'lumot ko'rmaydi | `CASHIER` | Tashrif yakunlangan | 1. `/cashier` da tashrifni ochish<br>2. `GET /api/visits/:id/bill` | Tashxis/shikoyat/izoh ko'rinmaydi, `bill` javobida tibbiy maydon yo'q | Yuqori |
| `TC-PAY-032` | REGISTRATOR va SHIFOKOR kassa API'siga kira olmaydi | `RECEPTIONIST`, `DOCTOR` | Har rol bilan kirgan | 1. `GET /api/payments`, `POST /api/payments`, `GET /api/payments/unpaid-visits` | Barchasi `403 FORBIDDEN` | Kritik |
| `TC-PAY-033` | Qaytarishdan keyin qolgan qarzni to'lash | `CASHIER` | Qisman to'langan tashrifda ADMIN qisman qaytarish qilgan (qarz yana paydo bo'lgan) | 1. `GET /api/visits/:id/bill` — qarzni ko'rish<br>2. `POST /api/payments` bilan shu qarzni to'lash | Qarz yana `0` ga tushadi, yangi `PAYMENT` yozuvi `201` bilan yaratiladi, tashrif kassa navbatidan chiqadi | Yuqori |

## Test natijalari

| Keys | Sana | Muhit | Commit | Natija |
| --- | --- | --- | --- | --- |
| — | — | — | — | ⏳ T-54 regress doirasida bajariladi (`t54-regress-reja.md`) |
