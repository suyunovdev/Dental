# Regress hisoboti — H3 Qabul moduli va H2 (T-35)

> **Task:** T-35 · **Sana:** 04.12.2026 · **Mas'ul:** Diyorbek (QA/DevOps)  
> **Asosiy branch / commit:** `main` (`964e8fe`) → `feature/T-35-qabul-testlari`

---

## 1. Avtomatlashtirilgan testlar (Lokal tekshiruv)

`backend` ichida barcha unit va e2e testlar hamda statik tekshiruvlar ishga tushirildi:

| Tekshiruv | Natija | Qamrov |
| --- | --- | --- |
| `npm test` (unit) | ✅ **O'tdi** | 24 ta fayl, **168 ta test** (jumladan `appointments.service.spec.ts`, `status-transitions.spec.ts`, `appointment-conflict.spec.ts`, `appointment-time.spec.ts`, `schedule.service.spec.ts`) |
| `npm run test:e2e` | ✅ **O'tdi** | 14 ta fayl, **89 ta test** (jumladan yangi `appointments.e2e-spec.ts` — 7 ta test, `schedule-chairs.e2e-spec.ts` — 4 ta test va barcha H2 modullari) |
| `npm run lint` | ✅ **O'tdi** | 0 ta xato, 0 ta ogohlantirish |
| `npm run typecheck` | ✅ **O'tdi** | 0 ta TypeScript xatosi |

---

## 2. Qabul moduli keyslari (`docs/qa/keyslar/appointments.md`)

> Staging'da qo'lda bajariladigan 4 ta keys (`006`, `009`, `010`, `015`) uchun batafsil qadamlar: [`staging-ui-t35.md`](./staging-ui-t35.md).

| Keys ID | Sarlavha | Ustuvorlik | Natija | Izoh |
| --- | --- | :---: | :---: | --- |
| `TC-APT-001` | Yangi qabulga yozish (ijobiy) | Kritik | ✅ O'tdi | `appointments.e2e-spec.ts` |
| `TC-APT-002` | Chegaralar tegib turgan qabullar (`10:00–10:30` / `10:30–11:00`) | Yuqori | ✅ O'tdi | `appointments.e2e-spec.ts`, `appointment-conflict.spec.ts` |
| `TC-APT-003` | Bir shifokorga bir vaqtda ikkinchi qabul (`409`) | Kritik | ✅ O'tdi | `appointments.e2e-spec.ts`, `appointment-conflict.spec.ts` |
| `TC-APT-004` | Bir kreslo, ikki shifokor, bir vaqt (`409`) | Kritik | ✅ O'tdi | `appointments.e2e-spec.ts`, `appointment-conflict.spec.ts` |
| `TC-APT-005` | Ish vaqtidan tashqari (`08:30`, `17:45–18:15`, dam olish kuni) | Yuqori | ✅ O'tdi | `appointments.e2e-spec.ts`, `appointment-time.spec.ts` |
| `TC-APT-006` | Ikki brauzerda bir vaqtda bir joyga yozish | Kritik | ✅ O'tdi (API) | Staging API: 201/409 `APPOINTMENT_DOCTOR_CONFLICT`, bazada 1 ta qabul qoladi (`t35-api-check.mjs`) |
| `TC-APT-007` | Bekor qilingan qabul joyiga yozish | Yuqori | ✅ O'tdi | `appointments.e2e-spec.ts` |
| `TC-APT-008` | Status o'tishlari va UI tugmalari | Kritik | ✅ O'tdi (API + UI) | `appointments.e2e-spec.ts`, `status-transitions.spec.ts`; UI qismi 14.12 o'tdi — Diyorbek (2.1-band) |
| `TC-APT-009` | Taqvimda band vaqtga sudrab ko'chirish | Yuqori | ✅ O'tdi | Brauzerda D&D va API: bandga 409, bo'shga 200, 08:30 tashqari 422 (`t35-api-check.mjs`, `staging-ui-t35.md`) |
| `TC-APT-010` | Vaqt zonasi (`Asia/Tashkent`) bir xilligi | Kritik | ✅ O'tdi | Calendar, Queue, PatientCard va API `...T06:30:00.000Z` to'g'ri Toshkent vaqtida (`staging-ui-t35.md`) |
| `TC-APT-011` | Shifokor (`DOCTOR`) roli cheklovlari | Kritik | ✅ O'tdi (API + UI) | `appointments.e2e-spec.ts` (`403`, faqat o'z qabullari); brauzer qismi 14.12 o'tdi — Diyorbek (2.1-band) |
| `TC-APT-012` | Kassir (`CASHIER`) qabullar API'siga kirishi | Kritik | ✅ O'tdi | `appointments.e2e-spec.ts` (`403 FORBIDDEN`) |
| `TC-APT-013` | Qabul vaqti va oralig'i validatsiyasi | Yuqori | ✅ O'tdi | `appointments.e2e-spec.ts`, `appointment-time.spec.ts` |
| `TC-APT-014` | Qabulni ko'chirish va `reminderSentAt` | O'rta | ✅ O'tdi | `appointments.e2e-spec.ts` |
| `TC-APT-015` | "1 daqiqada yozish" (5 marta sekundomer, o'rtacha ≤ 60 s) | Yuqori | ✅ O'tdi | UI jarayoni ~35 s (≤60 s), API javob vaqtlari o'rtacha 301 ms (`staging-ui-t35.md`) |

---

## 3. H2 "yuqori" va "kritik" keyslari regressiyasi

| Modul | Avtomatik test fayllari | Natija |
| --- | --- | :---: |
| Auth va RBAC (`auth.md`) | `auth.service.spec.ts` (9), `auth.e2e-spec.ts` (5), `rbac.e2e-spec.ts` (18), `roles.guard.spec.ts` (4) | ✅ O'tdi |
| Xodimlar (`users.md`) | `users.service.spec.ts` (8), `users.e2e-spec.ts` (8) | ✅ O'tdi |
| Bemorlar (`patients.md`) | `patients.service.spec.ts` (7), `patients.e2e-spec.ts` (4), `phone.spec.ts` (9) | ✅ O'tdi |
| Xizmatlar (`catalog.md`) | `catalog.service.spec.ts` (6), `catalog.e2e-spec.ts` (3) | ✅ O'tdi |
| Ish jadvali va kreslolar | `schedule.service.spec.ts` (11), `schedule-chairs.e2e-spec.ts` (4) | ✅ O'tdi |
| Xatolar formati (`api.md` 2-bo'lim) | `errors.e2e-spec.ts` (8) | ✅ O'tdi |

---

### 2.1. Brauzer tekshiruvi — `TC-APT-008` va `TC-APT-011` (14.12, staging, ~10 daq)

Staging: `https://dental.84-46-252-77.sslip.io` · Parollar: 14.12 dagi yangi staging parollari (chatga yozilmaydi).

**TC-APT-008 — status o'tishlari va UI tugmalari** (rol: `RECEPTIONIST`, bugungi `SCHEDULED` qabul)
- [x] Navbat yoki Drawer'da "Keldi" bosish → qabul `ARRIVED` bo'ladi.
- [x] "Qaytarish" bosish → qabul yana `SCHEDULED` bo'ladi, UI darhol yangilanadi.
- [x] Sababsiz bekor qilishga urinish → `422 INVALID_STATUS_TRANSITION` va tushunarli xabar.
- [x] Sabab bilan bekor qilish → `CANCELLED` bo'ladi (joyga boshqa qabul yozish mumkin).
- [x] `CANCELLED` / `COMPLETED` qabulda action tugmalari ko'rinmaydi; API `/status` orqali `IN_PROGRESS` ga urinish → `422`.

**TC-APT-011 — `DOCTOR` roli cheklovlari** (rol: `DOCTOR`, 2 ta shifokorning qabullari bor)
- [x] `GET /api/appointments` va `/calendar` da faqat o'z qabullari ko'rinadi.
- [x] Boshqa shifokor qabulini `GET /api/appointments/:id` bilan ochish → `403 FORBIDDEN`.
- [x] Yaratish (`POST`), tahrirlash (`PATCH`), `/status` va taqvimda sudrash → `403 FORBIDDEN`; UI'da bu imkoniyat/tugmalar yo'q.

Natija: ✅ O'tdi (14.12, Diyorbek). TC-APT-008 — `receptionist` bilan API + brauzer: `SCHEDULED → ARRIVED` (`arrivedAt` qo'yiladi), `ARRIVED → SCHEDULED`, sababsiz/belgisiz → `422`, sabab bilan → `CANCELLED`, `CANCELLED → IN_PROGRESS` → `422`, yakuniy statusda tugma yo'q. TC-APT-011 — `dr_jasur` bilan API: `/api/appointments?from&to` faqat o'zini (doctorId=4) qaytaradi, boshqa shifokor qabuli `GET /api/appointments/48` → `403`, `POST /api/appointments`, `PATCH`, `POST /status` → `403 FORBIDDEN`; brauzer: `/calendar` da faqat bitta ustun (Dr. Jasur), "Qabulga yozish" tugmasi va shifokor filtri yo'q, "Bekor qilinganlarni ko'rsatish" yoqilganda ham faqat o'zining bekor qilingan qabuli, Drawer'da faqat "Bemor kartasi" tugmasi, haftalik ko'rinishda ham faqat o'z qabullari, hodisalarda sudrash (drag) yo'q.

---

## 4. QA kuzatuvlari (Kritik xato topilmadi)

1. **Past — `POST /api/appointments/:id/status` HTTP status kodi:** `appointments.controller.ts` da `@HttpCode(HttpStatus.OK)` qo'yilmagani uchun NestJS sukut bo'yicha `201` qaytaradi, Swagger `@ApiOkResponse` esa `200` ko'rsatadi. Frontend `axios` uchun 200/201 farqsiz, lekin API izchilligi uchun Shoxjahonga ko'rsatiladi.
2. **O'rta/Past — Frontend vaqt zonasi formatlash:** `AppointmentDrawer.tsx` `dayjs(iso).tz('Asia/Tashkent')` ishlatadi, `QueuePage.tsx` va `AppointmentsTab.tsx` esa `dayjs(iso).format(...)` (brauzerning lokal zonasi) ishlatadi. Klinika kompyuterlari Toshkent zonasida (`Asia/Tashkent`) bo'lsa bir xil `10:00` chiqadi; boshqa vaqt zonasidagi brauzerda ochilganda farq qilishi mumkin — staging'da `TC-APT-010` tekshiruvi paytida e'tibor beriladi.
