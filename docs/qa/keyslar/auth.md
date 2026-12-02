# Test-keyslar: Auth va RBAC (`auth`)

Manba: [docs/arxitektura.md](../../arxitektura.md) (9, 10-bo'limlar), [docs/api.md](../../api.md) (4.1-bo'lim), [docs/tz/diyorbek-qa-devops.md](../../tz/diyorbek-qa-devops.md) (T-26).

| ID | Sarlavha | Rol | Oldingi shart | Qadamlar | Kutilgan natija | Ustuvorlik |
| --- | --- | --- | --- | --- | --- | --- |
| `TC-AUTH-001` | Muvaffaqiyatli kirish (`ADMIN`) | Public | `admin` foydalanuvchisi faol | 1. `POST /api/auth/login` (yoki `/login` sahifasi) ga to'g'ri `username` va parol yuborish | `200 OK`, `accessToken` va `user` (`Me`) qaytadi, `rt` HttpOnly cookie o'rnatiladi; UI `/dashboard` ga yo'naltiradi | Kritik |
| `TC-AUTH-002` | Joriy foydalanuvchi ma'lumotini olish (`/me`) | Hamma | Tizimga kirgan, `accessToken` bor | 1. `Authorization: Bearer <accessToken>` bilan `GET /api/auth/me` so'rovi | `200 OK`, joriy xodimning `id`, `fullName`, `username`, `roles`, `mustChangePassword` maydonlari qaytadi | Yuqori |
| `TC-AUTH-003` | Tokenni yangilash (refresh rotatsiyasi) | Public (cookie) | Kirishda `rt` cookie olingan | 1. `POST /api/auth/refresh` ga `rt` cookie bilan so'rov yuborish | `200 OK`, yangi `accessToken` va yangilangan `rt` cookie qaytadi; eski `rt` bekor qilinadi | Kritik |
| `TC-AUTH-004` | Kassir xodimlar sahifasi/API'siga kirishga urinishi | `CASHIER` | `cashier` sifatida kirgan | 1. `GET /api/users` ga so'rov yuborish (yoki brauzerda `/staff` URL'ini to'g'ridan-to'g'ri ochish) | API `403 FORBIDDEN` qaytaradi; UI da `403` sahifasi ko'rsatiladi | Kritik |
| `TC-AUTH-005` | Tizimdan chiqish (`logout`) va "Orqaga" bosish | Hamma | Tizimga kirgan | 1. `POST /api/auth/logout` chaqirish<br>2. So'ng `POST /api/auth/refresh` yuborish (UI da brauzer "Orqaga" tugmasini bosish) | `204 No Content`, `rt` cookie tozalanadi; refresh `401 UNAUTHORIZED` qaytaradi; himoyalangan sahifa `/login` ga qaytaradi | Yuqori |
| `TC-AUTH-006` | Parolni muvaffaqiyatli almashtirish | Hamma | Tizimga kirgan | 1. `POST /api/auth/change-password` ga to'g'ri `currentPassword` va 8+ belgili `newPassword` yuborish | `204 No Content`, `mustChangePassword = false` bo'ladi; boshqa faol sessiyalar (refresh tokenlar) yopiladi | Yuqori |
| `TC-AUTH-007` | Noto'g'ri parol bilan kirish | Public | Faol foydalanuvchi bor | 1. `POST /api/auth/login` ga mavjud `username` va xato parol yuborish<br>2. Mavjud bo'lmagan `username` bilan ham sinash | Ikkala holatda ham `401 INVALID_CREDENTIALS`, bir xil umumiy xabar ("Login yoki parol noto'g'ri") | Yuqori |
| `TC-AUTH-008` | Tokensiz himoyalangan endpointga so'rov | Public | Token berilmagan | 1. `Authorization` sarlavhasisiz `GET /api/auth/me` va `GET /api/patients` ga so'rov yuborish | `401 UNAUTHORIZED` | Kritik |
| `TC-AUTH-009` | Login limiti (6-urinishda bloklash) | Public | 1 daqiqa ichida bir IP'dan urinishlar | 1. Bir IP'dan 1 daqiqa ichida ketma-ket 5 marta xato parol bilan `POST /api/auth/login` yuborish<br>2. 6-marta `POST /api/auth/login` yuborish | 1–5-urinishlar `401 INVALID_CREDENTIALS`; 6-urinishda `429 TOO_MANY_REQUESTS` ("Juda ko'p urinish") qaytadi | Yuqori |
| `TC-AUTH-010` | Boshqa endpointlar login limitiga tushmasligi | `ADMIN` | Tizimga kirgan | 1. Bir daqiqa ichida ketma-ket 6–10 marta `GET /api/auth/me` va `GET /api/patients` ga so'rov yuborish<br>2. Shu bilan birga login endpointi 5/min limitda ekanini tekshirish | Barcha `GET /api/auth/me` va `GET /api/patients` so'rovlari `200 OK` qaytaradi (`429` ga tushmaydi) | Yuqori |
| `TC-AUTH-011` | `mustChangePassword = true` holatida cheklov | Hamma | Yangi yaratilgan yoki paroli tiklangan xodim | 1. Kirishdan keyin `GET /api/patients` ga so'rov yuborish<br>2. `GET /api/auth/me` va `POST /api/auth/change-password` ga murojaat qilish | `GET /api/patients` -> `403 PASSWORD_CHANGE_REQUIRED`; `/auth/me`, `/auth/change-password`, `/auth/logout` esa ruxsat etiladi | Yuqori |
| `TC-AUTH-012` | Eski (bekor qilingan) refresh tokenni qayta ishlatish | Public (cookie) | `rt1` bilan `refresh` qilingan, yangi `rt2` olingan | 1. Qayta `rt1` cookie bilan `POST /api/auth/refresh` yuborish<br>2. So'ng `rt2` bilan `POST /api/auth/refresh` yuborish | `rt1` -> `401 UNAUTHORIZED`; xavfsizlik qoidasiga ko'ra foydalanuvchining barcha sessiyalari (`rt2` ham) bekor qilinadi | Kritik |
| `TC-AUTH-013` | Bloklangan xodimning kirishga urinishi | Public | `isActive = false` qilingan xodim | 1. Bloklangan xodimning to'g'ri login va paroli bilan `POST /api/auth/login` yuborish | `403 USER_BLOCKED` (kirishga ruxsat berilmaydi) | Kritik |
| `TC-AUTH-014` | Sahifani yangilash (F5) da sessiyaning saqlanishi | `RECEPTIONIST` | Brauzerda kirgan, `rt` cookie faol | 1. Bemorlar sahifasida F5 (reload) bosish | `/api/auth/refresh` orqali yangi `accessToken` olinadi va foydalanuvchi tizimda qoladi | Yuqori |
| `TC-AUTH-015` | Parolni almashtirishda zaif yoki login bilan bir xil parol | Hamma | Tizimga kirgan | 1. `newPassword` ni 7 belgi qilib yoki `username` bilan bir xil qilib `POST /api/auth/change-password` yuborish<br>2. Xato `currentPassword` bilan sinash | Validatsiya xatosi (`400 VALIDATION_ERROR`) yoki xato joriy parolda `401 INVALID_CREDENTIALS` | O'rta |

## Test natijalari

| Keys | Sana | Muhit | Commit | Natija |
| --- | --- | --- | --- | --- |
| TC-AUTH-010 | 02.12.2026 | staging | 4442a4d | ✅ O'tdi — 10× `/me` va `/patients` → `200 OK`, 6-login → `429 TOO_MANY_REQUESTS` |
| TC-AUTH-010 | 02.12.2026 | e2e (lokal) | e7e52a7 | ✅ O'tdi — e2e test: TC-AUTH-010 |
