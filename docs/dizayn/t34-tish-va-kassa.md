# T-34: Tish formulasi, davolash rejasi va to'lov ekranlari — yakuniy dizayn spetsifikatsiyasi

> **Holat:** v1.0 (11.12.2026) · **Muallif:** Sanjar (Dizayner)  
> **Kimga:** Jahongir (T-41 Tish formulasi, T-43 Tashrif va Shifokor ish stoli, T-50 Kassa), Nurmuhammad (T-42 Davolash rejasi).  
> **Asos:** [tokenlar.md](tokenlar.md), [ekranlar.md](ekranlar.md), [matnlar.md](matnlar.md), [api.md](../api.md) (`Receipt`), va `main` dagi amaldagi sahifalar.

---

## 1. Tish formulasi (`ToothChart` · T-41)

- **Joylashuv (FDI, shifokor nigohida — bemorning o'ng tomoni chapda):**
  - **Doimiy (`11–48`, 32 tish):**
    - Yuqori: `18 17 16 15 14 13 12 11 | 21 22 23 24 25 26 27 28`
    - Pastki: `48 47 46 45 44 43 42 41 | 31 32 33 34 35 36 37 38`
  - **Sut tishlari (`51–85`, 20 tish):**
    - Yuqori: `55 54 53 52 51 | 61 62 63 64 65`
    - Pastki: `85 84 83 82 81 | 71 72 73 74 75`
- **Almashtirgich (`Segmented`):** `Doimiy (11–48)` | `Sut (51–85)`. Standart: bemor 6 yoshdan kichik bo'lsa sut, aks holda doimiy.
- **Tish tugmasi o'lchami:** `40 × 48 px` (`≥ 40 px` planshetda barmoq bilan bosish qulay), `borderRadius: 8`, `tabular-nums`.
  - Yuqori qatorida tish raqami (`11 px`), pastki qatorida holat kodi (`13 px`, Bold: `—`, `C`, `Pl`, `P`, `Pt`, `R`, `K`, `I`, `0`).
  - Tanlangan tish: `3px solid colorPrimary`; oddiy tish: `1px solid` holatning `borderColor` i ([tokenlar.md](tokenlar.md) 3.2-bo'lim).
- **Tish bosilganda yon panel / oyna:**
  - Hozirgi holat, shifokor va sana; oxirgi 5 ta yozuv tarixi (`GET /patients/:id/teeth/:toothNumber/history`).
  - `OPEN` tashrifda (tahrir rejimida): holat tanlash + izoh → `"Saqlash"`; `"Xizmat qo'shish"` → xizmat + miqdor (`toothNumber` avtomatik to'ldirilgan).
  - Bemor kartasida (`readOnly`): faqat ko'rish va tarix.
- **Pastda izohlar (legend):** 9 ta holatning barchasi rangli kod belgisi (`22 px`) + o'zbekcha nomi bilan ko'rsatiladi.
- **Kun va Tun rejimi:** `useTone()` orqali holat ranglari qorong'i fonda ham WCAG kontrastini saqlaydi.

---

## 2. Tashrif sahifasi (`/visits/:id` · T-43)

- **Kim ko'radi:** tashrifning shifokori (`OPEN` — tahrir, `COMPLETED` — faqat ko'rish); `ADMIN` — faqat ko'rish.
- **Yuqori sarlavha (`Card`):**
  - Bemor F.I.Sh., yoshi, telefon, tashrif statusi (`OPEN` / `COMPLETED`), shifokor va boshlanish vaqti.
  - Agar `allergies` bo'lsa — **to'liq kenglikdagi qizil `Alert`** ([matnlar.md](matnlar.md) 5-bo'lim).
- **Asosiy kontent (2 ustunli yoki vertikal bloklar, `1024 px` planshetda ustma-ust):**
  1. **Tish formulasi (`ToothChart`)** + o'ngda tanlangan tish paneli (holatni saqlash va tarix).
  2. **Klinik yozuvlar (`Form`):** Shikoyat (`complaint`), Tashxis (`diagnosis`, yakunlash uchun majburiy), Izoh (`note`) + `"Saqlash"` tugmasi.
  3. **Bajarilgan xizmatlar (`Table`):** Xizmat nomi, Tish №, Miqdor, Narx (`unitPrice`), Jami (`amount`, `tabular-nums`), O'chirish (`OPEN` da). Tepada `"+ Xizmat qo'shish"` modali.
  4. **Hisob-kitob bloki (`Card`):** Jami (`subtotal`), Chegirma (`discountAmount`), To'lanadi (`total`), va `"Tashrifni yakunlash"` (`Button type="primary"`, `OPEN` da).
- **Yakunlash tasdig'i (`Modal`):** [matnlar.md](matnlar.md) 5-bo'limdagi matn → `Yopish` / `Ha, yakunlash`. Tashxis bo'sh bo'lsa `422 DIAGNOSIS_REQUIRED` xabari chiqadi.
- **Yakunlangan holat (`COMPLETED`):** barcha maydonlar va tugmalar `disabled` / yashirin, tepada `"Tashrif yakunlangan"` `Tag` ko'rinadi.

---

## 3. Shifokor ish stoli (`/doctor` · T-43)

- **Kim ko'radi:** faqat `DOCTOR` (`refetchInterval: 30_000`).
- **Tuzilma:**
  - `PageHeader`: `"Shifokor ish stoli"` + bugungi sana.
  - **1-blok (`Card`, ustuvor):** `"Keldi (kutmoqda) · N"` — `ARRIVED` qabullar ajratilgan (`colorWarning` sarlavha va `4px` chap chegara), kutish daqiqasi va primary `"Qabulni boshlash"` tugmasi.
  - **2-blok (`Card`):** Bugungi barcha qabullar ro'yxati (vaqt, bemor F.I.Sh., kreslo, `StatusTag`, amal tugmasi: `"Qabulni boshlash"`, `"Davom ettirish"` `IN_PROGRESS` uchun, `"Ko'rish"` `COMPLETED` uchun; `CANCELLED` yashirin).
- **4 holat:** `Skeleton`, `EmptyState` ("Bugun qabullar yo'q"), `ErrorState` ("Qayta urinish"), ma'lumot.

---

## 4. Davolash rejasi (`PlansTab` · `/patients/:id`, T-39/T-42)

- **Kim ko'radi:** `ADMIN`, `DOCTOR` (`DOCTOR` yaratadi, bosqich/band qo'shadi va holatini `PLANNED` → `DONE` / `CANCELLED` ga o'zgartiradi).
- **Tuzilma (`Card` ro'yxati):**
  - Har bir reja (`TreatmentPlan`) alohida `Card`: sarlavha (`title`), shifokor, status `StatusTag` (`ACTIVE` / `COMPLETED` / `CANCELLED`), izoh va umumiy jami (`total`, `CANCELLED` bandlar kirmaydi).
  - Ichida **bosqichlar (`stage`) bo'yicha guruhlangan jadval:**
    - Ustunlar: `Xizmat`, `Tish №`, `Miqdor`, `Narx`, `Summa` (`tabular-nums`), `Holat` (`PLANNED` / `DONE` / `CANCELLED`), `Amal` (`"Bajarildi"`, `"Bekor"`).
    - Har bosqich pastida **bosqich jami** ko'rsatiladi.
  - Modallar: `"+ Yangi davolash rejasi"` va `"+ Band qo'shish"`; `"Bajarildi"` bosilganda qaysi tashrifda bajarilganini (`visitId`) bog'lash oynasi.

---

## 5. Kassa (`/cashier` · T-50) va To'lov modallari

### 5.1 Kassa sahifasi (`/cashier`)

- **Kim ko'radi:** `CASHIER`, `ADMIN`.
- **3 ta tab (`Tabs`):**
  1. **`To'lanmaganlar`** (`UnpaidVisit`): qidiruv (bemor F.I.Sh. yoki telefon), jadval ustunlari — `Sana`, `Bemor` (kartaga havola + telefon), `Shifokor`, `Jami`, `To'langan`, `Qarz` (`colorError` qalin, `tabular-nums`), `"To'lov"` (`primary`) tugmasi.
  2. **`To'lovlar jurnali`** (`Payment`): sana oralig'i, usul (`CASH` / `CARD` / `TRANSFER`) filtri; tepada 5 ta `Statistic` karta (`Naqd`, `Karta`, `O'tkazma`, `Qaytarilgan`, `Sof tushum`); jadvalda `Chek` (`PrinterOutlined`) va `Qaytarish` (`RollbackOutlined`, faqat `ADMIN`) tugmalari.
  3. **`Qarzdorlar`** (`DebtorsTable`): qarzi kattalar ro'yxati va Excel eksport.

### 5.2 To'lov oynasi (`PayModal`, eni `640 px`)

- **Tarkib:**
  - Tashrif hisob-kitobi (`Descriptions`: bemor, shifokor, jami, chegirma, to'langan, qolgan qarz).
  - Chegirma havolasi/tugmasi (faqat hali to'lov bo'lmagan tashrifda: `CASHIER ≤ 10%`, `ADMIN` cheksiz; sabab majburiy).
  - Summa (`MoneyInput`, `1 ≤ amount ≤ qarz`, standart qolgan qarz to'ldirilgan).
  - To'lov usuli (`Segmented`: `Naqd` | `Karta / Terminal` | `O'tkazma (Click / Payme)`).
  - Izoh (`Input`, ixtiyoriy).
  - `"To'lovni qabul qilish"` (`Button type="primary"`, `Idempotency-Key` bilan — ikki marta bosish dublikat yaratmaydi).
- **Muvaffaqiyat holati (`Result status="success"`):** to'langan summa, qolgan qarz va darhol **`"Chekni chop etish"`** tugmasi.
- **Xatolar:** `PAYMENT_EXCEEDS_DEBT`, `DISCOUNT_NOT_ALLOWED` — modal yopilmaydi ([matnlar.md](matnlar.md) 4-bo'lim).

### 5.3 Qaytarish oynasi (`RefundModal`, faqat `ADMIN`)

- Asl to'lov ma'lumoti (usul o'zgarmaydi), summa (`1 ≤ amount ≤ qaytarilmagan qism`), sabab (`TextArea`, majburiy, ≥ 3 belgi), tugmalar: `Yopish` / `Qaytarish` (`danger`).
- *UI review qayd (T-53 uchun):* amaldagi `RefundModal.tsx` dagi yopish tugmasi `"Bekor qilish"` o'rniga [matnlar.md](matnlar.md) 2-bo'lim bo'yicha **`"Yopish"`** bo'lishi kerak.

---

## 6. Chek shabloni (80 mm · `Receipt`, `api.md` 3-bo'lim)

- **Muhit qoidasi:** kun/tun rejimidan qat'i nazar chek har doim **oq fonda (`#FFFFFF`) faqat qora matnda (`#000000`)** chop etiladi.
- **O'lcham va shrift:** `@page { size: 80mm auto }`, kontent eni `72 mm`, `font: 12px/1.35 'Courier New', monospace`, punktirli chiziqlar (`1px dashed #000`).
- **Tuzilma (`Receipt`):**
  1. Sarlavha (markazda): `clinicName` (`14 px` Bold), `clinicPhone`.
  2. Rekvizitlar: `Chek №` (yoki `Qaytarish №`: `receiptNo`), `Sana` (`DD.MM.YYYY HH:mm`), `Bemor` (`patient`), `Shifokor` (`doctor`), `Kassir` (`cashier`).
  3. Xizmatlar (`lines`): har satrda xizmat nomi (+ `(tish N)` agar `toothNumber` bo'lsa), ostida `quantity × unitPrice` va o'ngda `amount`.
  4. Yakun: `Jami` (`subtotal`), `Chegirma` (agar `discountAmount > 0`), `To'lanadi` (`total`), **`To'landi` / `Qaytarildi`** (`paidNow`, Bold `13 px`), `Usul` (`method`), `Jami to'langan` (`paidTotal`), **`Qarz`** (`debtLeft`, Bold `13 px`).
  5. Pastki izoh (markazda): **`Ichki kvitansiya — fiskal chek emas`** va `Salomat bo'ling!`.

---

## 7. Figma va uchrashuv (T-34 qabul mezoni)

- Barcha ekranlar Figma'dagi **`05 Ekranlar`** sahifasida joylashtiriladi (`05-tish-va-kassa.svg`).
- `main` dagi Jahongir (T-41, T-43, T-50) va Nurmuhammad (T-42) komponentlari bilan tekshirildi; nomuvofiqliklar T-53 (UI review) ro'yxatiga kiritiladi.
