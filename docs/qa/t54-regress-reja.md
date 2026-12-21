# T-54 · To'liq regress — reja

> **Task:** T-54 · **Mas'ullar:** Diyorbek (QA/DevOps), Ilyos (PM) · **Muddat:** 23.12.2026
> **Maqsad:** feature freeze oldidan butun tizimni (H1–H5) boshidan tekshirish va **pilotga tayyormi?** degan savolga aniq javob berish.
> **Natija (deliverable):** xatolar ro'yxati (GitHub issue) + yakuniy xulosa Ilyosga: `pilot-ready` yoki `bloklovchi xatolar bilan`.

## 1. Qamrov

| Modul | Keyslar fayli | Asosiy xavf | Rol | Muhit |
| --- | --- | --- | --- | --- |
| Kirish va sessiya | `keyslar/auth.md` | Rol o'zgarsa/bloklansa darhol kuchga kirishi | Barchasi | staging API |
| Xodimlar, rollar, jadval | `keyslar/users.md` | Parol tiklash, bloklash | `ADMIN` | staging API |
| Preyskurant | `keyslar/catalog.md` | Narx o'zgarishi eski tashrifga ta'sir qilmasligi | `ADMIN`, `DOCTOR` | staging API |
| Bemorlar | `keyslar/patients.md` | Telefon normallashtirish, dublikat, arxiv | `RECEPTIONIST` | staging UI + API |
| Qabul | `keyslar/appointments.md` | To'qnashuv, ish vaqti, TZ, D&D | `RECEPTIONIST`, `DOCTOR` | staging UI + API |
| Tibbiy karta, tashrif, fayl | `keyslar/medical-cards.md` | Egalik (`o'z bemori`), diagnostika, fayl turi | `DOCTOR` | staging API + UI |
| **To'lov, chegirma, qaytarish, chek** | **`keyslar/payments.md`** | **Pul yo'qolmasligi, dublikat to'lov, qarz hisobi** | `CASHIER`, `ADMIN` | staging UI + API |
| **Hisobotlar** | `keyslar/payments.md` (`TC-PAY-024..029`) | Kun chegarasi, yig'indilar, rollar | `ADMIN`, `CASHIER` | staging API |
| Rol matritsasi | `keyslar/*.md` + `arxitektura.md` 9-bo'lim | Har rol faqat o'ziga ruxsat etilganini qilishi | 4 rol | staging API |

H1 (auth/users/catalog/patients) va H2–H4 keyslari oldin yozilgan — T-54 da **qayta o'qilmaydi**, faqat regress sifatida bajariladi. Yangi yozilgan keyslar: `payments.md` (32 ta, 19.12).

## 2. Alohida e'tibor talab qiladigan tekshiruvlar

| # | Tekshiruv | Qanday | Asos |
| --- | --- | --- | --- |
| 1 | **Ikki marta bosish** | Kassa va to'lov tugmasini tez 2–3 marta bosish; tarmoqni "Slow 3G" qilib sekinlashtirib takrorlash | `TC-PAY-008`, `arxitektura.md` 7.3 |
| 2 | **Kun chegarasi 23:50** | Tizim soatini yoki to'lov vaqtini Toshkent `23:50` va `00:10` ga yaqin qilib ikki kunda tekshirish; `summary` va `daily-revenue` solishtirish | `TC-PAY-024`, `arxitektura.md` 7.7 (`19:00Z`) |
| 3 | **Pul yig'indisi qo'lda hisobga mos** | Davr bo'yicha `GET /api/payments` ro'yxatini Excel/da yig'ib `totals` bilan solishtirish | `TC-PAY-023` |
| 4 | **Rol matritsasi** | 4 rol (`ADMIN`, `RECEPTIONIST`, `DOCTOR`, `CASHIER`) bilan bir xil 6–8 ta so'rov yuborib `200/403` ni jadvalga solishtirish | `arxitektura.md` 9-bo'lim |
| 5 | **Tablet 1024×768** | Brauzer oynasini 1024×768 ga keltirib: kalendar, kassa, tashrif sahifasi, bemor kartasi — gorizontal scroll yo'qligi, tugmalar bosilishi | T-54 talabi |
| 6 | **Barcha avtomatik testlar** | `npm test`, `npm run test:e2e`, `npm run lint`, `npm run typecheck`, frontend testlari | CI bilan bir xil |

## 3. Muhit va ma'lumot

- **Asosiy muhit:** staging (`main`dan avtomatik deploy) + lokal (`npm run dev`) brauzer tekshiruvlari uchun.
- **Test akkauntlari:** `docs/qa/test-reja.md` dagi seed akkauntlar (soxta ma'lumot, haqiqiy bemor ma'lumoti ishlatilmaydi).
- **Test to'plami:** `payments.md` uchun 1 ta bemor, 3 ta tashrif: to'liq to'lov, qisman to'lov + chegirma, qaytarish uchun. Summalar yumaloq (`500 000`, `200 000`, `100 000`) — hisobni qo'lda tekshirish oson.
- **Skrinshotlar:** faqat soxta seed ma'lumot bilan, public repoga haqiqiy ma'lumot tushmaydi.

## 4. Bosqichlar va jadval (19–23.12)

| Sana | Bosqich | Ish | Natija |
| --- | --- | --- | --- |
| 19.12 | Tayyorgarlik | `keyslar/payments.md` (32 keys) + shu reja | ✅ Tayyor |
| 20.12 | API regress | `t54-api-check.mjs` (auth, patients, appointments, medical, **payments**, reports, rol matritsasi) — staging'da yugurish | PASS/FAIL jadvali |
| 21.12 | Brauzer regress | 4 rol bilan staging UI: kalendar, navbat, tashrif, kassa, hisobotlar; double-click va TZ | UI natijalari |
| 22.12 | Maxsus + chekka holatlar | 23:50 kun chegarasi, qo'lda yig'indi, tablet 1024×768, avtomatik testlar (unit/e2e/lint/typecheck/build) | To'liq natija |
| 23.12 | Xulosa | Xatolar GitHub issue sifatida (P0/P1/P2 yorlig'i bilan), `t54-hisobot.md`, Ilyosga "pilot-ready?" xulosasi | Hisobot + qaror |

Kuniga taxminan 2–3 soat; vaqt yetmasa birinchi navbatda `Kritik` keyslar bajariladi.

## 5. Kirish va chiqish mezonlari

**Boshlash sharti:**
- PR #67 (T-45), #68 (T-59), #69 (T-62/#63) `main`ga qo'shilib, staging `main` bilan yangilangan bo'lishi.
- Ochiq xatolar (#70 Nginx 413, #71 allergiya banneri) staging'da ma'lum — regressda qayta topilsa "yangi" deb sanalmaydi.

**Tugatish sharti (pilot-ready):**
- `Kritik` keyslarning 100% i o'tgan;
- ochiq `Kritik`/`Yuqori` xato yo'q (yoki Ilyos yozma ravishda qabul qilgan);
- pul hisob-kitobi (`TC-PAY-001..004`, `023`, `024`, `029`) qo'lda tekshiruvga mos;
- rol matritsasi 4 rol uchun mos;
- avtomatik testlar yashil.

## 6. Topilgan xatolar

| # | Issue | Modul | Daraja | Holat |
| --- | --- | --- | --- | --- |
| 1 | #70 | Fayl yuklash (Nginx 413 HTML) | O'rta | Ochiq (T-45 dan) |
| 2 | #71 | Allergiya banneri F5 gacha qoladi | Past | Ochiq (T-45 dan) |
| 3 | TC-PAY-014 | Chegirma sababi bo'sh joy bo'lsa ham qabul qilinadi | Past | Ochiq (19.12, `t54-hisobot.md`) |

## 7. Yakuniy xulosa (20.12 holatiga; 23.12 da tasdiqlanadi)

- **Pilotga tayyormi?** — **Shartli ha.** `Kritik`/`Yuqori` darajali ochiq xato
  yo'q: API regress 57/57 PASS, shifokor izolyatsiyasi 6/6 PASS (7.4),
  avtomatik testlar yashil (backend 177, frontend 160, lint/typecheck/build),
  4 rol brauzer regressi o'tdi. Qolgan 3 ta kichik shart: PAY-014 uchun issue
  ochish, 1024×768 ni ko'z bilan ko'rish, CI (E2E) yashilligi.
- **Bloklovchi xatolar:** — yo'q. Ochiq: #70 (O'rta, Nginx 413), #71 (Past,
  allergiya banneri), TC-PAY-014 (Past, chegirma sababi `"   "`).
- **Tavsiya (Ilyosga):** — pilotni boshlash mumkin. PAY-014 keyingi sprintda
  tuzatilsin (chegirma sababi faqat audit uchun, pul hisobiga ta'sir qilmaydi);
  #70 va #71 T-45 dan ma'lum, alohida rejalashtiriladi.
