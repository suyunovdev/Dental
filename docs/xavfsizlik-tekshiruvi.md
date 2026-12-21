# Xavfsizlik tekshiruvi hisoboti (T-58)

**Tekshirilgan sana:** 2026-12-04 (**yangilangan:** 2026-12-21, T-58/T-61)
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

## 6. `npm audit --omit=dev` natijasi (2026-12-21 da qayta tekshirildi)

**Birinchi tekshiruv (2026-12-04):** 6 ta zaiflik (barchasi tranzitiv bog'liqliklarda), 1 ta critical — `cross-spawn`.

**Tuzatish (T-58, PR #53):** `backend/` ichida `npm audit fix` (majburiy `--force` siz) ishga tushirildi — `cross-spawn` `7.0.6` → `7.1.2` ga yangilandi, **critical zaiflik qolmadi**.

**Hozirgi holat (2026-12-21, `npm audit --omit=dev`):** 10 ta zaiflik — **0 critical**, 5 high, 5 moderate. Barchasi faqat tranzitiv bog'liqliklarda bo'lib, `npm audit fix --force` breaking-change versiyalarga tushiradi (`prisma@6.12.0` va `exceljs@1.7.0`):

| Paket | Daraja | Izoh va qabul qilingan qaror |
| --- | :---: | --- |
| `effect` (`<=3.22.0`, `@prisma/config` → `prisma@7.10.1` orqali) | high | ReDoS (`GHSA-7589-6fvf-x4pw`). Faqat Prisma CLI (`migrate`, `generate`) ichida ishlaydi, tashqi foydalanuvchi kiritgan regex bilan ishlatilmaydi. `--force` Prisma 7 ni `prisma@6.12.0` ga tushirib yuboradi (loyiha talabi: Prisma 7). **Qaror:** `prisma@7.10.1` saqlanadi (`risk accepted`). |
| `unzipper` (`<=0.12.4`, `exceljs@4.4.0` orqali) | high | Zip Slip (`GHSA-2756-j7rr-9464`). `exceljs@4.4.0` — npm'dagi eng so'nggi barqaror reliz (`4.4.1-prerelease.0` dan tashqari); `--force` `exceljs@1.7.0` ga tushiradi. Bizda `exceljs` ikki joyda ishlatiladi: (1) `reports/xlsx.ts` faqat fayl **yozadi**; (2) `scripts/import-lib.ts` (T-61) esa faqat admin/DevOps tomonidan CLI orqali berilgan ishonchli klinika `.xlsx` faylini xotirada o'qiydi (HTTP upload ochilmagan va ZIP arxivini diskka ochmaydi). **Qaror:** `exceljs@4.4.0` saqlanadi (`risk accepted`). |
| `glob` (`<=14.0.5`), `archiver`, `zip-stream`, `uuid` (`<11.1.1`) (`exceljs@4.4.0` orqali) | moderate | `exceljs` ichidagi tranzitiv paketlar; ilovada UUID uchun `node:crypto` `randomUUID()` ishlatiladi. **Qaror:** Dependabot orqali kuzatib boriladi, upstream reliz chiqqanda yangilanadi. |

## 7. Repo tarixida sir qolmaganini tekshirish (2026-12-21)

- **Hech qachon commit qilinmagan sir fayllari:** `git log --all --diff-filter=A --name-only` natijasiga ko'ra butun tarixda `.env`, `*.pem`, `*.key`, `*.p12`, `id_rsa` fayllari qo'shilgan soni — **0** (faqat `.env.example`, `backend/.env.example`, `frontend/.env.example` mavjud).
- **To'liq commit tarixi skani:** `git rev-list --all` dagi barcha **253 ta commit** `git grep -E` orqali GitHub tokenlari (`ghp_…`, `github_pat_…`), AWS kalitlari (`AKIA…`), Telegram bot tokenlari va `-----BEGIN … PRIVATE KEY-----` andozalari bo'yicha tekshirildi. Natija: **0 ta haqiqiy sir** (faqat [runbook.md](ops/runbook.md) dagi hujjat misol matni).
- **GitHub Secret scanning:** `https://github.com/suyunovdev/Dental/security` sahifasida Secret scanning faolligi ko'rinadi (`StatusCode: 200`, `Secret scanning` mavjud). Ogohlantirishlar API endpointi (`secret-scanning/alerts`) faqat repo egasi (`suyunovdev`) ruxsati bilan ochiladi; shuning uchun `suyunovdev` repo **Security → Secret scanning** bo'limida ochiq alert yo'qligini tasdiqlashi kerak (Push protection bilan birga).
