# Xavfsizlik tekshiruvi hisoboti (T-58)

**Tekshirilgan sana:** 2026-12-04 (**yangilangan:** 2026-12-21, T-58/T-61; 2026-12-25, PR #101)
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

## 6. `npm audit --omit=dev` natijasi (2026-12-22 da qayta tekshirildi)

**Birinchi tekshiruv (2026-12-04):** 6 ta zaiflik (barchasi tranzitiv bog'liqliklarda), 1 ta critical — `cross-spawn`.

**Tuzatish (T-58, PR #53 & T-58-61-yakuniy):** `backend/` ichida `@nestjs/mau` olib tashlandi, `@nestjs/cli` va `minimatch` yangilandi. `npm audit fix` ishga tushirildi.

**Hozirgi holat (2026-12-25, `npm audit --omit=dev`):** ✅ `backend/` va `frontend/` da **0 ta zaiflik**.

**Tuzatish (PR #101, 2026-12-25, `fix(deps): Dependabot xavfsizlik ogohlantirishlarini yopish`):** `backend/package.json` ga `overrides` qo'shildi — `mysql2 ^3.27.0`, `unzipper ^0.12.5`, `uuid ^11.1.1`, `effect ^3.22.6`, `@nestjs/cli` → `minimatch 11.0.22`; `frontend/package.json` da `axios ^1.23.0` ga ko'tarildi. Quyidagi 4 ta zaiflik shu bilan yopildi (avvalgi holat — 2026-12-22, risk accepted edi):

| Paket | Daraja | Qanday yopildi |
| --- | :---: | --- |
| `effect` (`<=3.22.0`, `@prisma/config` → `prisma@7.10.1` orqali) | high | ReDoS (`GHSA-7589-6fvf-x4pw`). `overrides` bilan `effect ^3.22.6` ga chiqarildi, Prisma 7 saqlanadi. |
| `mysql2` (`<=3.24.6`, `prisma@7.10.1` orqali) | high | SQL injection (`GHSA-f763-mv98-7rv9`). `overrides` bilan `mysql2 ^3.27.0` ga chiqarildi. |
| `unzipper` (`<=0.12.4`, `exceljs@4.4.0` orqali) | high | Zip Slip (`GHSA-2756-j7rr-9464`). `overrides` bilan `unzipper ^0.12.5` ga chiqarildi, `exceljs` saqlanadi. |
| `uuid` (`<11.1.1`, `exceljs@4.4.0` orqali) | moderate | Buffer bounds check (`GHSA-w5hq-g745-h8pq`). `overrides` bilan `uuid ^11.1.1` ga chiqarildi. |

**Avvalgi holat (2026-12-22, tarix uchun):** 7 ta zaiflik (6 high, 1 moderate; maydonlar zanjiri bilan). Haqiqiy asosiy paketlar 4 ta bo'lib, barchasi tranzitiv edi va o'sha paytda risk accepted qarori qilingan edi:

| Paket | Daraja | Izoh va qabul qilingan qaror |
| --- | :---: | --- |
| `effect` (`<=3.22.0`, `@prisma/config` → `prisma@7.10.1` orqali) | high | ReDoS (`GHSA-7589-6fvf-x4pw`). Faqat Prisma CLI config'ini o'qishda ishlaydi, tashqi kiritilgan regex bilan ishlamaydi. `--force` Prisma 7 ni `prisma@6.19.3` ga tushiradi (loyiha talabi: Prisma 7). **Qaror:** `prisma@7.10.1` saqlanadi (`risk accepted`). |
| `mysql2` (`<=3.24.6`, `prisma@7.10.1` orqali) | high | SQL injection (`GHSA-f763-mv98-7rv9`). Prisma CLI ichida mavjud, bizning loyiha faqat PostgreSQL (`pg` adapter) ishlatadi. **Qaror:** `risk accepted`. |
| `unzipper` (`<=0.12.4`, `exceljs@4.4.0` orqali) | high | Zip Slip (`GHSA-2756-j7rr-9464`). `exceljs` stream reader'ida joylashgan, biz loyihada faqat `xlsx.readFile` (JSZip) ishlatamiz. HTTP upload ochilmagan. **Qaror:** `exceljs@4.4.0` saqlanadi (`risk accepted`). |
| `uuid` (`<11.1.1`, `exceljs@4.4.0` orqali) | moderate | Buffer bounds check (`GHSA-w5hq-g745-h8pq`). Zaiflik v3/v5/v6 da, `exceljs` esa faqat v4 ni ishlatadi. **Qaror:** `risk accepted`. |

⚠️ `unzipper 0.12` override tufayli `exceljs`ning oqimli o'quvchisi (`ExcelJS.stream.xlsx.WorkbookReader`) ishlamaydi ("reading 'sheets'" xatosi). Faylni o'qish uchun faqat `xlsx.readFile` / `xlsx.load` ishlatilsin.

## 7. Repo tarixida sir qolmaganini tekshirish (2026-12-21)

- **Hech qachon commit qilinmagan sir fayllari:** ✅ `git log --all --diff-filter=A --name-only` natijasiga ko'ra butun tarixda `.env`, `*.pem`, `*.key`, `*.p12`, `id_rsa` fayllari qo'shilgan soni — **0** (faqat `.env.example`, `backend/.env.example`, `frontend/.env.example` mavjud).
- **To'liq commit tarixi skani:** ✅ `git rev-list --all` dagi barcha **253 ta commit** `git grep -E` orqali GitHub tokenlari (`ghp_…`, `github_pat_…`), AWS kalitlari (`AKIA…`), Telegram bot tokenlari va `-----BEGIN … PRIVATE KEY-----` andozalari bo'yicha tekshirildi. Natija: **0 ta haqiqiy sir** (faqat [runbook.md](ops/runbook.md) dagi hujjat misol matni).
- **GitHub Secret scanning va Push protection:** ✅ Tekshirildi — `https://github.com/suyunovdev/Dental/security` da Secret scanning yoqilgan, ochiq ogohlantirishlar soni **0**, push protection yoqilgan.
- **Staging `GET /api/audit-logs` tekshiruvi:** ✅ `admin` bilan `200` (479 yozuv), tokensiz `401`.
