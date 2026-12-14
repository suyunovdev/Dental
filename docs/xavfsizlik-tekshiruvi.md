# Xavfsizlik tekshiruvi hisoboti (T-58)

**Tekshirilgan sana:** 2026-12-04 (**yangilangan:** 2026-12-14, T-58 PR #53)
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
| Telegram bot xatolarida bot tokeni yashiriladi | ✅ | **PR #48** (`fix/T-56-telegram-log-token`) merge qilindi (`8d7a24d`), xato matnidan token yashiriladi; e2e testlarda bot o'chirilgan (**PR #51**) |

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

## 6. `npm audit --omit=dev` natijasi (2026-12-14 da yangilandi)

**Birinchi tekshiruv (2026-12-04):** 6 ta zaiflik (barchasi tranzitiv bog'liqliklarda), 1 ta critical — `cross-spawn`.

**Tuzatish (T-58, PR #53):** `backend/` ichida `npm audit fix` (majburiy `--force` siz) ishga tushirildi — `cross-spawn`
`7.0.6` → `7.1.2` ga yangilandi, **critical zaiflik qolmadi**. `package-lock.json` shu PR tarkibida.

**Hozirgi holat (`npm audit --omit=dev`):** 10 ta zaiflik — 0 critical, 5 high, 5 moderate. Qolganlarining sababi:

| Paket | Daraja | Nima uchun tuzatilmadi |
| --- | :---: | --- |
| `effect` (`prisma`, `@prisma/config` orqali) | high | ReDoS faqat tashqi foydalanuvchi bergan regex bilan ishga tushadi; bizda `prisma` faqat migratsiya/generate uchun. `npm audit fix --force` uni `prisma@6` ga tushirardi — sxema buziladi, shuning uchun qoldirildi |
| `unzipper`, `exceljs`, `archiver` | high / moderate | `exceljs@4.4.0` (T-49 hisobotlari uchun) ichidagi tranzitiv bog'liqliklar. Biz `exceljs` bilan faqat fayl **yozamiz**, tashqi ZIP ochmaymiz. Yechim: `exceljs` yangi versiyasi yoki boshqa kutubxona — Ilyos bilan kelishiladi |
| `uuid`, `glob` | moderate | `exceljs` orqali keladi; biz `node:crypto` `randomUUID()` ishlatamiz |

Qolgan 5 high: `prisma`, `@prisma/config`, `effect` (bitta sabab — ReDoS) va `exceljs`, `unzipper` (ZIP). Ikkala guruh ham
foydalanuvchi kiritgan regex yoki ZIP bilan ishlamaydi. Bu band Ilyosga ma'lum qilinadi (T-58 qabul mezoni: "yoki sababi yozilgan").

## 7. Repo tarixida sir qolmaganini tekshirish (2026-12-14)

- **Hech qachon commit qilinmagan sir fayllari:** `git log --all --diff-filter=A --name-only` bo'yicha barcha tarixda
  qo'shilgan fayllar orasida faqat `.env.example`, `backend/.env.example`, `frontend/.env.example` bor; haqiqiy `.env`,
  `*.pem`, `*.key`, `*.p12`, `id_rsa` fayllari **yo'q**.
- **Tarix matni bo'yicha skan:** `git log -p --all` butun tarixi quyidagi andozalar bo'yicha qidirildi:
  GitHub tokenlari (`ghp_…`, `github_pat_…`), AWS kaliti (`AKIA…`), Telegram bot tokeni (`123456789:AA…`),
  `-----BEGIN … PRIVATE KEY-----`. Natija: faqat `docs/` dagi misol matni (`STAGING_SSH_KEY` — "shunday ko'rinadi" degan yozuv),
  haqiqiy sir **topilmadi**. (`gitleaks` o'rnatilmagan, shuning uchun qidiruv qo'lda, shu andozalar bilan qilindi.)
- **GitHub Secret scanning ogohlantirishlari:** API limiti tugagani uchun (403) skript bilan tekshirib bo'lmadi —
  repo **Security → Secret scanning** tabi brauzerda ochilib, ochiq ogohlantirish yo'qligi tasdiqlanishi kerak (band ochiq).
