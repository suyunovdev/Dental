# Xavfsizlik tekshiruvi hisoboti (T-58)

**Tekshirilgan sana:** 2026-12-04
**Asos:** [docs/arxitektura.md](arxitektura.md) (10-bo'lim) va [docs/tz/muhammadyusuf-backend-2.md](tz/muhammadyusuf-backend-2.md) (T-58).

---

## 1. Kirish va sessiya

| Band | Holat | Izoh |
| --- | :---: | --- |
| Parol bcrypt (cost 12), ≥ 8 belgi, login bilan bir xil emas | ✅ | `backend/src/common/password.ts` (cost 12), `auth` va `users` DTO/servislarida tekshiriladi |
| Login xatosi doim bir xil ("Login yoki parol noto'g'ri") | ✅ | `backend/src/auth/auth.service.ts` (`INVALID_CREDENTIALS`) |
| Login urinishlari limiti (daqiqasiga 5 urinish → 429) | ✅ | `@Throttle({ default: { limit: 5, ttl: 60000 } })` + `ThrottlerGuard` (`auth.controller.ts`), `trust proxy` yoqilgan (`main.ts`) |
| Access token 15 daqiqa (xotirada), refresh token httpOnly cookie (`Path=/api/auth`, `SameSite=Strict`, bazada SHA-256 hash) | ✅ | `backend/src/auth/auth.service.ts`, `frontend/src/api/client.ts` |
| Refresh rotatsiyasi va o'g'irlangan/bekor qilingan token kelsa barcha sessiyalarni yopish | ✅ | `auth.service.ts` (`refreshToken` + `revokeAllSessions`) |
| Xodim bloklansa yoki paroli tiklansa barcha refresh tokenlari bekor qilinadi | ✅ | `users.service.ts` (`block`, `resetPassword` → `revokeAllSessions`) va `JwtAuthGuard` har so'rovda `isActive` tekshiradi |

## 2. API

| Band | Holat | Izoh |
| --- | :---: | --- |
| `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` | ✅ | `backend/src/main.ts` |
| SQL faqat Prisma orqali; `$queryRawUnsafe` ishlatilmagan | ✅ | Repo bo'yicha `$queryRawUnsafe` topilmadi; xom so'rovlar faqat parametrlangan tagged-template `$queryRaw` (`health`, `notifications`, `payments`, `reports`) |
| Har ID endpoint rol va egalikni (IDOR) tekshiradi | ✅ | `MedicalAccessService.assertCanView()`, `AppointmentsService`, `VisitsService`, `TreatmentPlansService`, `FilesService`, `DentalChartService` (`test/audit-security.e2e-spec.ts` bilan tasdiqlangan) |
| 500 xatoda stack trace qaytmaydi | ✅ | `GlobalExceptionFilter` (`backend/src/common/filters/global-exception.filter.ts`) |
| `helmet()` yoqilgan, production'da CORS (env bo'lmasa) va Swagger o'chiq | ✅ | `backend/src/main.ts` (`isProd = NODE_ENV === 'production'`) |

## 3. Ma'lumot va AuditLog

| Band | Holat | Izoh |
| --- | :---: | --- |
| Bemor, tashrif, tish holati, fayl, to'lov, xodim va katalog o'zgarishlari `AuditLog` ga yoziladi | ✅ | Barcha modullar `AuditService.log()` yoki tranzaksiya ichidagi `tx.auditLog.create()` dan foydalanadi |
| `GET /api/audit-logs` (faqat `ADMIN`, sahifalangan, yangisi birinchi) | ✅ | T-58 da `AuditController` (`backend/src/audit/audit.controller.ts`) qo'shildi |
| Loglarda parol, token, hash yashiriladi | ✅ | `AuditService` (`password\|hash\|token\|secret` → `[REDACTED]`) |
| Telegram bot xatolarida bot tokeni yashiriladi | ⚠️ | `main` da tuzatilmoqda: **PR #48** (`fix/T-56-telegram-log-token`, CI 3/3 yashil, review/merge kutilmoqda) |

## 4. Fayllar

| Band | Holat | Izoh |
| --- | :---: | --- |
| Fayl turi magic bytes orqali tekshiriladi (JPEG, PNG, WEBP, PDF); SVG/HTML rad etiladi | ✅ | `backend/src/files/file-type.ts` (`detectFileType`) |
| Hajm ≤ 15 MB (`FILE_TOO_LARGE` 413), diskdagi nom tasodifiy UUID, `path.resolve` cheklovi | ✅ | `backend/src/files/files.service.ts`, `files.controller.ts` |
| Fayl `GET /api/files/:id/content` orqali ruxsat + `nosniff` + `private, no-store` bilan beriladi | ✅ | `backend/src/files/files.controller.ts` |

## 5. Frontend va ochiq repo qoidalari

| Band | Holat | Izoh |
| --- | :---: | --- |
| `dangerouslySetInnerHTML` va `localStorage` da token yo'q | ✅ | `frontend/src/` bo'yicha tekshirildi (0 ta topildi) |
| Repoda `.env`, parol yoki kalit yo'q (faqat `.env.example`) | ✅ | `git ls-files` tekshirildi: faqat `.env.example`, `backend/.env.example`, `frontend/.env.example` |

## 6. `npm audit --omit=dev` natijasi (2026-12-04)

`backend/` ichida `npm audit --omit=dev` ishga tushirildi — 6 ta zaiflik ko'rsatildi (barchasi tranzitiv bog'liqliklarda):
- **`cross-spawn` (`7.0.0 - 7.0.6`, critical):** Windows'da batch fayl chaqirishga oid (`GHSA-ghv9-86vm-4v8m`, `GHSA-m6qr-m48x-3xhh`). Production server Linux Docker konteynerida ishlaydi; `npm audit fix` bilan yangilash mumkin.
- **`effect` (`<=3.22.0`, high, `@prisma/config` → `prisma` orqali):** ReDoS; `prisma` 7.x bilan keladi (`audit fix --force` `prisma@6` ga tushirib yuborishi mumkin, shuning uchun `prisma@7` saqlandi — tashqi foydalanuvchi regex'i bilan ishlatilmaydi).
- **`uuid` (`<11.1.1`, moderate, `exceljs` orqali):** `exceljs@4.4.0` bog'liqligi; biz to'g'ridan-to'g'ri `node:crypto` `randomUUID()` ishlatamiz.
