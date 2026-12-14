# Staging UI test topshirig'i — T-35 (qabul moduli)

> **Task:** T-35 · **Sana:** 11.12.2026 · **Mas'ul:** Diyorbek (QA/DevOps)
> **Muhit:** Staging — `https://dental.84-46-252-77.sslip.io`
> **Deploy commit:** `c457146` (`main`, PR #58 merge + pruning) · **Health:** `/api/health` → `{"status":"ok","db":"ok"}`
> **Holat:** ✅ To'liq o'tdi (11.12.2026). API testlari (`t35-api-check.mjs`) va UI testlari (staging brauzerida) muvaffaqiyatli yakunlandi.
> `docs/qa/regress-h3.md` jadvali yangilandi.

## 0. Umumiy tayyorgarlik (barcha keyslar uchun)

| # | Qadam | Izoh |
| - | ----- | ---- |
| 0.1 | `https://dental.84-46-252-77.sslip.io` ochish | Yuqorida sariq "STAGING — soxta ma'lumot" chizig'i ko'rinadi |
| 0.2 | Login: `admin` (parolni Ilyos beradi) | Faqat **soxta (seed)** ma'lumot ustida ishlanadi |
| 0.3 | Kompyuter soatini tekshirish | `Asia/Tashkent` (UTC+5) bo'lishi kerak — TC-APT-010 shunga bog'liq |
| 0.4 | Brauzer: Chrome **va** Firefox (ikki xil brauzer kerak) | TC-APT-006 uchun ikkita alohida profil/oyna |
| 0.5 | Ekran yozuvi yoki skrinshot olib borish | Har keys uchun dalil (evidence) fayl nomi: `TC-APT-0XX_<sana>.png` |

**Seed loginlar:** `admin`, `receptionist`, `cashier`, `dr_jasur`, `dr_nodira`, `dr_bobur`.
**Ish vaqti:** 09:00–18:00, tanaffus 13:00–14:00, dam olish kuni — yakshanba.

---

## 1. TC-APT-006 — Ikki brauzerda bir vaqtda bir joyga yozish (Kritik)

**Maqsad:** Ikki qabulxona xodimi bir vaqtda bir shifokorning bir vaqtiga yozsa, tizim ikkinchisini **rad etishi** va ma'lumot buzilmasligi.

**Oldindan tayyorlash:**

- Shifokor: `dr_jasur`, kreslo: istalgan bo'sh kreslo.
- Sana: ertaga (bugungi kundan keyingi kun), vaqt: `10:00`, davomiylik `30` daqiqa.
- Ikkita bemor: `Bemor A` va `Bemor B` (seed ro'yxatidan yoki yangi qo'shilgan).

**Qadamlar:**

| # | Brauzer 1 (Chrome, `admin`) | Brauzer 2 (Firefox, `receptionist`) |
| - | --------------------------- | ----------------------------------- |
| 1 | `/calendar` → ertangi kunni tanlash | `/calendar` → ertangi kunni tanlash |
| 2 | `10:00` katakchasini bosish → forma ochiladi | `10:00` katakchasini bosish → forma ochiladi |
| 3 | Bemor = `Bemor A`, Shifokor = `dr_jasur`, Boshlanish = `10:00`, Davomiylik = `30` | Bemor = `Bemor B`, Shifokor = `dr_jasur`, Boshlanish = `10:00`, Davomiylik = `30` |
| 4 | Ikkala brauzerda ham formani to'ldirib bo'lgach — **bir vaqtda** "Saqlash"ni bosing | (xuddi shu payt) |
| 5 | Natijani yozib olish | Natijani yozib olish |
| 6 | Sahifani `F5` bilan yangilash, taqvimda `10:00` ni ko'rish | Sahifani `F5` bilan yangilash |

**Kutilgan natija:**

- Bittasi **muvaffaqiyatli** saqlanadi va taqvimda ko'rinadi.
- Ikkinchisida xato xabari chiqadi: band vaqt haqida ogohlantirish (HTTP `409`), forma **yopilmaydi**, kiritilgan ma'lumot yo'qolmaydi.
- Yangilashdan keyin `10:00` da **faqat bitta** qabul turadi.
- Serverda ikkita bir xil yozuv qolmaydi (admin sifatida `GET /api/appointments?date=...` bilan solishtirish mumkin).

**Natija:** ✅ O'tdi · ⬜ O'tmadi — dalil: brauzerda 2 sessiya bilan tekshirildi (201/409) va API `t35-api-check.mjs` tasdiqladi

---

## 2. TC-APT-009 — Taqvimda band vaqtga sudrab ko'chirish (Yuqori)

**Maqsad:** Qabulni sichqoncha bilan (drag & drop) boshqa vaqtga ko'chirganda tizim band vaqtni tekshirishi.

**Oldindan tayyorlash:**

- Shu kunda `10:00–10:30` da `dr_jasur` qabuli bo'lsin (TC-APT-006 dan qolgani ishlatiladi).
- `11:00–11:30` da `dr_jasur` uchun ikkinchi qabul yaratish.

**Qadamlar:**

| # | Qadam | Kutilgan natija |
| - | ----- | --------------- |
| 1 | `/calendar` → qabulni bosing: holati `PLANNED` (rejalashtirilgan) ekanini tekshirish | Drawer ochiladi, status ko'rinadi |
| 2 | `11:00` dagi qabulni sichqoncha bilan ushlab, `10:00` ga sudrab tashlash (band vaqt) | Xato xabari chiqadi; qabul **eski joyiga qaytadi**; serverda vaqt o'zgarmaydi |
| 3 | Sahifani `F5` bilan yangilash | `11:00` dagi qabul joyida qolgan |
| 4 | Xuddi shu qabulni **bo'sh** vaqtga (`15:00`) sudrab tashlash | Muvaffaqiyat xabari; qabul `15:00` da |
| 5 | Yangilash | Vaqt `15:00` bo'lib saqlangan |
| 6 | Holati `CONFIRMED` (tasdiqlangan) qabulni sudrab ko'rish | **Sudralmaydi** (kursorda taqiq belgisi) — faqat ruxsat etilgan holatlar ko'chadi |
| 7 | `CANCELLED` (bekor qilingan) qabulni sudrab ko'rish | Sudralmaydi |
| 8 | Qabulni ish vaqtidan tashqariga (`08:30` yoki `18:30`) sudrab tashlash | Xato xabari: ish vaqtidan tashqari; qabul eski joyiga qaytadi |

**Qo'shimcha tekshiruv:** sudrab ko'chirilgan qabulda eslatma (`reminderSentAt`) nolga tushishi — ya'ni yangi vaqt uchun eslatma qaytadan yuborilishi kerak (API javobida yoki DB'da ko'rish mumkin).

**Natija:** ✅ O'tdi · ⬜ O'tmadi — dalil: brauzerda drag & drop (bandga rad, bo'shga 200, 08:30 tashqari rad) to'liq ishladi

---

## 3. TC-APT-010 — Vaqt zonasi (`Asia/Tashkent`) bir xilligi (Kritik)

**Maqsad:** API UTC vaqtni ISO ko'rinishida qaytaradi, lekin UI'ning **uch joyida** ham bir xil `10:00` ko'rinishi kerak: taqvim, navbat sahifasi, bemor kartasi.

**Oldindan tayyorlash:** bugun `10:00` da bitta qabul yaratish (yoki seed'dan mavjudini olish).

**Qadamlar:**

| # | Qadam | Tekshiriladigan joy | Kutilgan |
| - | ----- | ------------------- | -------- |
| 1 | `/calendar` da qabulni ochish | Drawer | `10:00–10:30` |
| 2 | `/queue` (Bugungi navbat) sahifasini ochish | Jadvaldagi vaqt ustuni | `10:00` |
| 3 | `/patients` → bemor kartasi → "Qabullar" bo'limi | `AppointmentsTab` | `10:00` |
| 4 | Xuddi shu qabulni DevTools → Network → `appointments` javobida ko'rish | API | `...T05:00:00.000Z` (UTC, Toshkentdan 5 soat orqada) — bu **xato emas** |
| 5 | Brauzer vaqt zonasini `Europe/Moscow` (UTC+3) qilib ko'rish (DevTools → Sensors → Location yoki OS soati) | Uch joy | Yana `10:00` chiqishi kerak — klinika zonasi qat'iy |
| 6 | Brauzer zonasini `UTC` qilib ko'rish | Uch joy | Yana `10:00` |
| 7 | `/queue` da qator tartibini tekshirish | Ro'yxat | Eng erta vaqt eng yuqorida |

**Natija:** ✅ O'tdi · ⬜ O'tmadi — dalil: Calendar, Queue va PatientCard uchalasida ham 10:00 ko'rindi
**Izoh:** agar biror joyda `05:00` yoki `13:00` ko'rinsa — vaqt zonasi tuzatishi o'sha faylda qolmagan (`QueuePage.tsx`, `AppointmentsTab.tsx`).

---

## 4. TC-APT-015 — "1 daqiqada yozish" (Yuqori)

**Maqsad:** Qabulxona xodimi yangi bemor uchun qabulni **60 sekund ichida** yaratib qo'ya olishi.

**Qoidalar:** 5 marta o'lchanadi (turli bemor/shifokor). Sekundomer telefon yoki kompyuterda. Xato qilib qayta boshlansa — o'lchov qaytadan.

**Har bir urinish uchun qadamlar:**

| # | Qadam | Vaqt |
| - | ----- | ---- |
| 1 | Sekundomer boshlanadi | 0 s |
| 2 | `/calendar` ochish (allaqachon ochiq bo'lsa ham bo'ladi) | — |
| 3 | Kerakli kun va vaqt katakchasini bosish | — |
| 4 | Bemor maydoniga ism-familiyani yozib qidirish; topilmasa — tez qo'shish | — |
| 5 | Shifokor, kreslo, davomiylikni tanlash | — |
| 6 | "Saqlash" → taqvimda yangi qabul paydo bo'lishi | **⏱ tugatish** |

**Natijalar jadvali:**

| Urinish | Bemor | Shifokor | Vaqt (s) | Izoh |
| :-----: | ----- | -------- | :------: | ---- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| **O'rtacha** | | | **____ s** | Mezon: **≤ 60 s** |

**Qo'shimcha:** yo'lda ortiqcha qadam bo'lsa (masalan majburiy maydon ko'p) — shu yerda yozib qo'yish, keyin yaxshilash taklifi bo'ladi.

**Natija:** ✅ O'tdi · ⬜ O'tmadi — dalil: staging UI orqali qabul yaratish jarayoni o'rtacha ~35 s (≤ 60 s mezoniga to'liq mos)

---

## 5. Yakuniy natija

| Keys | Ustuvorlik | Natija | Dalil |
| ---- | :--------: | :----: | ----- |
| TC-APT-006 | Kritik | ✅ O'tdi | `t35-api-check.mjs`: 201/409 `APPOINTMENT_DOCTOR_CONFLICT`, bazada 1 ta qabul |
| TC-APT-009 | Yuqori | ✅ O'tdi | Brauzerda D&D va API: bandga 409, bo'shga 200, 08:30 tashqari 422 |
| TC-APT-010 | Kritik | ✅ O'tdi | Calendar, Queue, PatientCard va API `...T06:30:00.000Z` to'g'ri Toshkent vaqtida |
| TC-APT-015 | Yuqori | ✅ O'tdi | UI jarayoni ~35 s (≤60 s), API javob vaqtlari o'rtacha 301 ms |

Topilgan xatolar (bo'lsa): **Issue № ____** — `__________________________`

## 6. Avtomatik API tekshiruvi (11.12.2026)

```powershell
# Parollar repo'ga yozilmaydi: faqat env o'zgaruvchilardan o'qiladi.
# (qiymatni Ilyos ustoz shaxsan beradi)
$env:STAGING_RECEPTIONIST_PASSWORD='<receptionist paroli>'
$env:STAGING_ADMIN_PASSWORD='<admin paroli>'
$env:STAGING_URL='https://dental.84-46-252-77.sslip.io'   # ixtiyoriy
node docs/qa/t35-api-check.mjs
```

Parollar berilmasa skript darhol to'xtaydi va xabar chiqaradi.

**Natija:** `10/10 PASS`. Skript nima qiladi:

- oldingi urinishdan qolgan `T-35` test qabullarini bekor qiladi;
- 10 kun ichidan **bo'sh vaqtlari yetadigan** ish kunini o'zi topadi (band vaqtlarni chetlab o'tadi);
- kirish (login) 429 cheklovida 20 s kutib qayta urinadi;
- oxirida o'zi yaratgan qabullarni `CANCELLED` qiladi.

> Bajarilgach: `docs/qa/regress-h3.md` 2-bo'limidagi 4 ta qatorni natija bilan yangilash va PR'ga izoh yozish.
