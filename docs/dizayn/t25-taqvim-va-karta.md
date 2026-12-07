# T-25: Qabul taqvimi va Bemor kartasi — yakuniy dizayn spetsifikatsiyasi

> **Holat:** v1.0 (28.11.2026) · **Muallif:** Sanjar (Dizayner)  
> **Kimga:** Jahongir (T-31 Taqvim), Nurmuhammad (T-22 Bemor formasi, T-32 Qabulga yozish, T-42 Bemor kartasi).  
> **Asos:** [tokenlar.md](tokenlar.md), [ekranlar.md](ekranlar.md), [jahongir-frontend-1.md](../tz/jahongir-frontend-1.md), [nurmuhammad-frontend-2.md](../tz/nurmuhammad-frontend-2.md).

---

## 1. O'lchamlar va moslashuv (`1440 / 1280 / 1024`)

| O'lcham | Qurilma | Yon menyu (`Sider`) | `controlHeight` | Asosiy xususiyatlar |
| --- | --- | --- | --- | --- |
| `1440 px` | Desktop (registrator) | Ochiq (`240 px`) | `32 px` | Taqvimga 4–5 shifokor ustuni bemalol sig'adi; bemor kartasi sarlavhasi 1 qatorda |
| `1280 px` | Noutbuk (rahbar/kassir) | Ochiq (`220 px`) | `32 px` | 3–4 shifokor ustuni; katta jadvallarda gorizontal scroll yo'q |
| `1024 px` | Planshet (shifokor) | Yig'ilgan (`80 px` yoki `Drawer`) | `40 px` | Katta bosish maydoni; bemor kartasida tablar gorizontal scroll (`Tabs`), taqvimda 2–3 ustun |

---

## 2. Qabul taqvimi (`/calendar` · T-31)

### 2.1 `react-big-calendar` cheklovlari va ruxsat etilgan bezak

`react-big-calendar` ning vaqt to'ri, soat chiziqlari va ustun tuzilishi o'zgartirilmaydi. Dizayn quyidagi nuqtalarda qo'llanadi:

- **Tepada boshqaruv paneli (`56 px`, `colorBgContainer`, `border-bottom: 1px solid colorBorderSecondary`):**
  - Chapda: `<`, `Bugun`, `>` tugmalari + joriy sana (`28-noyabr 2026, Shanba`).
  - O'rtada: `Segmented` ko'rinish almashtirgichi (`Kun` | `Hafta`). Agar `Hafta` tanlanganda shifokor filtrlanmagan bo'lsa, taqvim o'rnida `Alert type="info"`: *"Haftalik ko'rinish uchun shifokorni tanlang"*.
  - O'ngda: Shifokorlar `Select` (multi/single), Kreslolar `Select`, `"Bekor qilinganlarni ko'rsatish"` `Switch` (standart `false`), va `+ Qabulga yozish` (`Button type="primary"`, `ADMIN`/`RECEPTIONIST` uchun).
- **Vaqt to'ri (`08:00–20:00`, `step={15}`, `timeslots={4}`):**
  - **Ish vaqtidan tashqari kataklar (`slotPropGetter`):** fon `colorBgLayout` / kulrang (`#F3F4F6`), ustiga bosib bo'lmaydigan vizual ishora.
  - **O'tgan vaqt (`currentTimeIndicator`):** `2 px` qalinlikda `colorPrimary` chiziq va chapda kichik doiracha. O'tgan soat kataklari biroz xira (`colorFillAlter`).
- **Qabul kartochkasi (`eventPropGetter` + custom `Event` komponenti):**
  - Fon: shifokorning `cardBg` rangi ([tokenlar.md](tokenlar.md) 4-bo'lim); chap chegara: `4px solid <User.color>`.
  - Matn: `fontSizeSM` (`12 px`), `colorText`, birinchi qatorda vaqt + **bemor F.I.Sh.** (`white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` — 40+ belgili uzun ismlar kesilmaydi, ustiga borganda `Tooltip` da to'liq ism + telefon chiqadi!).
  - Ikkinchi qatorda: qisqa status belgisi (`StatusTag` yoki ikonka + so'z) va kreslo nomi.
  - **Statuslar bo'yicha farqlash:**
    - `SCHEDULED` — oddiy `1px` chegara, ko'k nuqta/yorliq (`Yozilgan`)
    - `ARRIVED` — **qalin chegara** (`2px solid colorWarning`) + sariq `Keldi (kutmoqda)` belgisi
    - `IN_PROGRESS` — **to'q fon** (`User.color` to'liq, oq matn) + `Qabulda`
    - `COMPLETED` — **xira** (`opacity: 0.68`) + yashil `✓`
    - `NO_SHOW` — **kulrang** (`colorFillAlter` fon, `colorTextTertiary` matn)
    - `CANCELLED` — standart holatda yashirin; `Switch` yoqilganda chizilgan matn (`line-through`) va `colorErrorBg` chegara bilan ko'rinadi
  - **Bir vaqtda ko'p qabul (overlap):** `react-big-calendar` kartochkalarni yonma-yon (`50% / 33%` eni) joylaydi; minimal balandlik `28 px`, qisqa `15 daq` qabulda faqat 1-qator (vaqt + ism) ko'rinadi.
- **`DOCTOR` roli:** faqat o'z ustuni ko'rinadi, `+ Qabulga yozish` va drag-and-drop yashirin.

### 2.2 Qabul tafsiloti (`Drawer`, eni `420 px`)

- Sarlavha: bemor F.I.Sh. (uzun bo'lsa 2 qatorga o'tadi) + status `StatusTag`.
- Bloklar:
  - Vaqt va davomiylik (`28.11.2026 · 10:00–10:30 (30 daq)`)
  - Shifokor (rang nuqtasi + ism + mutaxassislik) va Kreslo
  - Bemor telefoni (`tel:` havola) va `"Bemor kartasini ochish"` havolasi
  - Izoh (`note` yoki `cancelReason` — bekor qilingan bo'lsa qizil blokda)
- Pastki tugmalar (rol va statusga qarab): `Keldi` (primary), `Ko'chirish`, `Kelmadi`, `Qabulni bekor qilish` (danger, sabab kiritish modali bilan).

### 2.3 Qabulga yozish modali (`AppointmentModal`, eni `540 px`)

- Fokus ochilganda darhol `PatientSelect` maydonida.
- Agar bemor topilmasa: modal ichida `"+ Yangi bemor"` bosilganda shu oynaning o'zida ixcham 3 maydonli blok (`Familiya*`, `Ism*`, `Telefon*`) ochiladi — sahifadan chiqib ketilmaydi.
- Maydonlar: Shifokor (`Select` — har birida rangli nuqta), Kreslo (`Select`, ixtiyoriy), Sana, Boshlanish vaqti (`15 daq` qadam), Davomiylik (`15 / 30 / 45 / 60 / 90`), yonida avtomatik tugash vaqti (`10:00 – 10:30`), `"Bemor hozir shu yerda"` `Checkbox`, Izoh.
- **Xato holatlari (modal yopilmaydi, ma'lumot saqlanadi):**
  - `409 APPOINTMENT_DOCTOR_CONFLICT` / `APPOINTMENT_CHAIR_CONFLICT` → modal tepasida qizil `Alert` ("Shifokor bu vaqtda band: 10:00–10:30") va vaqt maydonida qizil chegara.
  - `422 OUTSIDE_WORKING_HOURS` → sariq/qizil `Alert` ("Shifokor bu kuni 09:00–18:00 ishlaydi").

---

## 3. Bemor kartasi (`/patients/:id` · T-42) va Bemor formasi (T-22)

### 3.1 Yuqori sarlavha (`PatientHeaderCard`, `colorBgContainer`, `borderRadiusLG`)

- **Chap qism:**
  - Bemor F.I.Sh. (`fontSizeHeading2: 24 px`, Bold — 40+ belgili uzun ism ikki qatorgacha o'tadi, kesilmaydi)
  - Yoshi va tug'ilgan sanasi (`36 yosh · 14.05.1990`), jinsi, asosiy telefon (`+998 90 123 45 67`, `tabular-nums`), qo'shimcha telefon, `Telegram ulangan` / `Ulanmagan` kichik `Tag`.
- **O'ng qism:**
  - Qarz ko'rsatkichi (**faqat `ADMIN`, `RECEPTIONIST` va `CASHIER` ga ko'rinadi; `DOCTOR` ga ko'rinmaydi** — `arxitektura.md` 9-bo'lim): `PatientBalance.debt` > 0 bo'lsa `colorError` qalin, 0 bo'lsa `colorSuccess` ("Qarz yo'q")
  - Tugmalar: `"+ Qabulga yozish"` (`ADMIN`, `RECEPTIONIST`), `"Tahrirlash"` (`ADMIN`, `RECEPTIONIST`; `DOCTOR` da `"Allergiyani tahrirlash"`).
- **Allergiya ogohlantirishi (sarlavha ostida, to'liq kenglikda):**
  - Agar `allergies` to'ldirilgan bo'lsa — **doim ko'rinadigan qizil `Alert`** (`colorErrorBg` fon, `colorError` urg'u): *"Diqqat! Bemor allergiyasi / muhim kasalligi: ..."*.

### 3.2 Rolga qarab tablar (`Tabs`)

| # | Tab | Ruxsat | Mazmuni va holatlar |
| --- | --- | --- | --- |
| 1 | Umumiy | Hamma | Manzil, izoh, ro'yxatga olingan sana, shaxsiy ma'lumotlar |
| 2 | Qabullar | ADMIN, RECEPTIONIST, DOCTOR | Jadval: sana/vaqt, shifokor, kreslo, status (`CANCELLED` sababi bilan) |
| 3 | Tish formulasi | ADMIN, DOCTOR | `<ToothChart readOnly />` + tanlangan tish tarixi |
| 4 | Tashriflar | ADMIN, DOCTOR | Kengayadigan ro'yxat: sana, shifokor, tashxis, xizmatlar, jami |
| 5 | Davolash rejasi | ADMIN, DOCTOR | Bosqichlar, bandlar, bosqich jami va umumiy jami |
| 6 | Fayllar | ADMIN, DOCTOR | Rentgen/rasm miniatyuralari + PDF + yuklash (`≤ 15 MB`) |
| 7 | Balans | ADMIN, CASHIER, RECEPTIONIST | Umumiy hisob, to'langan, qarz, to'lovlar ro'yxati |
| 8 | O'zgarishlar | ADMIN | `AuditLog` jadvali |

### 3.3 Barcha majburiy edge holatlar (T-25 qabul mezoni)

- **Yuklanmoqda:** sarlavha va faol tab ichida AntD `Skeleton`.
- **Bo'sh:** har tabda `EmptyState` (masalan, Qabullar tabida `"Hozircha qabullar yo'q"` + `"+ Qabulga yozish"`).
- **Xato (500 / tarmoq):** `ErrorState` + `"Qayta urinish"` tugmasi.
- **`403` (ruxsat yo'q):** masalan, boshqa shifokorning bemori kartasi ochilganda tab ichida `Result status="403"` — matnlar [matnlar.md](matnlar.md) 4-bo'limdan olinadi.
- **Bemor formasi (`PatientFormModal`, eni `560 px`):**
  - Telefon kiritilgach (`onBlur`) `check-phone` chaqiriladi → bir nechta bemor topilsa sariq `Alert` (ismlar havolasi bilan, saqlashga to'sqinlik qilmaydi).
  - `409 PATIENT_DUPLICATE` → qizil `Alert` + `"Mavjud kartani ochish"` havolasi.
  - `DOCTOR` roli uchun faqat `allergies` maydoni faol, qolganlari `disabled`.

---

## 4. Figma sahifasi (`05 Ekranlar`)

- Yuqoridagi barcha ekranlar va holatlar Figma'dagi **`05 Ekranlar`** sahifasida `1440 px` (asosiy), `1280 px` va `1024 px` o'lchamlarda joylashtiriladi.
- Qatlamlar o'zbekcha nomlanadi; ikonkalar Ant Design Icons standartidan olinadi.
