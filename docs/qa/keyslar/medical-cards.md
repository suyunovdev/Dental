# Test-keyslar: Tibbiy karta (`dental-chart`, `visits`, `treatment-plans`, `files`)

Manba: [docs/api.md](../../api.md) (4.7–4.10), [docs/arxitektura.md](../../arxitektura.md) (9-bo'lim), [docs/tz/diyorbek-qa-devops.md](../../tz/diyorbek-qa-devops.md) (T-45).

| ID | Sarlavha | Rol | Oldingi shart | Qadamlar | Kutilgan natija | Ustuvorlik |
| --- | --- | --- | --- | --- | --- | --- |
| `TC-MED-001` | Tish formulasi: 32 doimiy + 20 sut tishi | `DOCTOR` | Ochiq tashrif | 1. `GET /api/patients/:id/teeth`<br>2. Har bir tishga har xil holat (`HEALTHY`, `CARIES`, `TREATED`, ...) yozish<br>3. Sut tishlariga (`51`–`85`) yozish | Barcha 52 holat qabul qilinadi, oxirgi holat `teeth` ro'yxatida ko'rinadi | Kritik |
| `TC-MED-002` | Noto'g'ri FDI raqami | `DOCTOR` | Ochiq tashrif | 1. `PUT .../teeth/19` va `.../teeth/99` ga holat yuborish (Swagger yoki API) | `400 VALIDATION_ERROR` / `DENTAL_CHART_INVALID_TOOTH` | Yuqori |
| `TC-MED-003` | Tish tarixi | `DOCTOR` | `TC-MED-001` bajarilgan | 1. `GET /api/patients/:id/teeth/:toothNumber/history` | Yozuvlar yangisi birinchi, shifokor ismi va sana bilan | Yuqori |
| `TC-MED-004` | Tashrifni boshlash | `DOCTOR` | Bugungi `ARRIVED`/`SCHEDULED` qabul | 1. `POST /api/visits` (`appointmentId`) | `201`, qabul `IN_PROGRESS`, tashrif ochiladi | Kritik |
| `TC-MED-005` | Tashrifga xizmat qo'shish (tish bilan va tishsiz) | `DOCTOR` | Ochiq tashrif | 1. Xizmatni `toothNumber` bilan qo'shish<br>2. Xizmatni tishsiz qo'shish<br>3. Xizmatni olib tashlash | 1–2: `201`, narx katalogdan nusxalanadi; 3: `200/204`, ro'yxatdan chiqadi | Kritik |
| `TC-MED-006` | Tashxissiz yakunlash | `DOCTOR` | Ochiq tashrif, `diagnosis` bo'sh | 1. `POST /api/visits/:id/complete` | `422 DIAGNOSIS_REQUIRED` | Kritik |
| `TC-MED-007` | Yakunlangach kassada chiqadi | `CASHIER` | Tashrif yakunlangan | 1. `GET /api/payments/pending` (kassa navbati) | Yakunlangan tashrif summasi bilan ro'yxatda | Kritik |
| `TC-MED-008` | Yakunlangandan keyin o'zgartirish | `DOCTOR` | Tashrif `COMPLETED` | 1. Xizmat qo'shish / olib tashlash / yakunlashga urinish | `422 VISIT_NOT_OPEN` | Yuqori |
| `TC-MED-009` | Preyskurant narxi o'zgarsa eski tashrif | `ADMIN`, `DOCTOR` | Ochiq tashrifda xizmat bor | 1. `PATCH /api/catalog/services/:id` bilan narxni o'zgartirish<br>2. Eski tashrifni ochish | Eski tashrifda narx eski qiymatda qoladi (nusxa olingan) | Yuqori |
| `TC-MED-010` | Davolash rejasi jami | `DOCTOR` | Bemor rejasi | 1. 2 ta band qo'shish<br>2. Bittasini `CANCELLED` qilish | Jami = faol bandlar `narx × miqdor` yig'indisi; bekor qilingan chiqmaydi | Yuqori |
| `TC-MED-011` | Fayl yuklash: JPEG, PNG, PDF | `DOCTOR` | Ochiq tashrif/bemor | 1. `.jpg`, `.png`, `.pdf` yuklash | `201`, tur fayl ichidan aniqlanadi | Yuqori |
| `TC-MED-012` | `.jpg` deb nomlangan `.exe` | `DOCTOR` | — | 1. `.exe` faylni `.jpg` qilib nomlab yuklash | `415 FILE_TYPE_NOT_ALLOWED` | Kritik |
| `TC-MED-013` | 16 MB dan katta fayl | `DOCTOR` | — | 1. 16 MB'dan katta fayl yuklash | `413 FILE_TOO_LARGE` | Yuqori |
| `TC-MED-014` | Boshqa shifokorning bemori fayli | `DOCTOR` (2-akkaunt) | Bemor 1-shifokorda | 1. 2-shifokor bilan fayl URL'ini ochish | `403 FORBIDDEN` | Kritik |
| `TC-MED-015` | Tizimdan chiqqandan keyin fayl URL'i | `DOCTOR` | Fayl yuklangan | 1. `POST /api/auth/logout`<br>2. Fayl URL'ini ochish | `401 UNAUTHORIZED` | Kritik |
| `TC-MED-016` | Allergiya ogohlantirishi | `DOCTOR` | Bemorda `allergies` to'ldirilgan | 1. Tashrif sahifasini ochish (`/visits/:id`) | Sariq/qizil ogohlantirish: "Diqqat! Allergiya..." | Yuqori |
| `TC-MED-018` | Shifokor boshqa shifokorning tashrifini ocholmaydi | `DOCTOR` (2-akkaunt) | 2 shifokorning tashrifi bor | 1. Shifokor bilan `GET /api/visits/:id` (boshqa shifokor tashrifi) | `403 FORBIDDEN` | Kritik |
| `TC-MED-019` | Kassir hisobida tibbiy maydonlar yo'q | `CASHIER` | Tashrif yakunlangan | 1. `GET /api/visits/:id/bill` | `200`/`403`; javobda `diagnosis`, `complaint` yo'q | Yuqori |
| `TC-MED-017` | Registrator va kassir tibbiy tablarni ko'rmaydi | `RECEPTIONIST`, `CASHIER` | Tizimga kirgan | 1. Bemor kartasini ochish<br>2. `GET /api/visits/:id`, `GET .../teeth` so'rash | Tibbiy tablar menyuda yo'q; API `403 FORBIDDEN` | Kritik |

## Test natijalari

| Keys | Sana | Muhit | Commit | Natija |
| --- | --- | --- | --- | --- |
| `TC-MED-002..006`, `008..010`, `012..014`, `017` | 16.12.2026 | unit + e2e (lokal) | `64af02d` | ✅ O'tdi — 42 unit + 36 e2e + 15 frontend test (`t45-hisobot.md` 1-bo'lim) |
| `TC-MED-001..003`, `011`, `012`, `014`, `015`, `017`, `019` | 18.12.2026 | staging API | `f9f0eb7` | ✅ O'tdi — `t45-api-check.mjs`: `28/28 PASS` (staging limiti 20 MB: `16 MB` → `201` kutilganidek; `20 MB` → Nginx HTML 413 topilmasi) |
| `TC-MED-001..006`, `011`, `015`..`018` | 18.12.2026 | staging brauzer | `f9f0eb7` | ✅ O'tdi — `dr_jasur`, `receptionist`, `dr_nodira` (o'z bemori read-only; begona bemor `id=4` API `403`) |
