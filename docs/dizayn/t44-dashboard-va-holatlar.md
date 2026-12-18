# T-44: Dashboard, hisobotlar va holatlar katalogi — yakuniy dizayn spetsifikatsiyasi

> **Holat:** v1.0 (11.12.2026) · **Muallif:** Sanjar (Dizayner)  
> **Kimga:** Nurmuhammad (T-51 Dashboard va Hisobotlar), Jahongir.  
> **Asos:** [tokenlar.md](tokenlar.md), [matnlar.md](matnlar.md), [sanjar-dizayner.md](../tz/sanjar-dizayner.md) (T-44), va `main` dagi `DashboardPage.tsx` / `ReportsPage.tsx`.

---

## 1. Dashboard (`/dashboard` · `ADMIN`)

### 1.1 Ierarxiya ("bir xil 4 ta kartochka" qolipisiz)

- **Sarlavha (`PageHeader`):** `"Bosh sahifa"`, bugungi sana (va har daqiqada yangilanish izohi), o'ngda `DatePicker` (kelajak sana tanlanmaydi).
- **Yuqori ko'rsatkichlar qatori (`Row gutter={[12, 12]}`):**
  1. **Eng muhim va katta karta — `Sof tushum`** (`xl=8`, `colorPrimary` fonda oq `30 px` raqam `tabular-nums`, tagida `Naqd · Karta · O'tkazma · Qaytarilgan` qatori).
  2. **Ixcham kartalar** (`xl=4` dan): `Yakunlangan tashriflar` va `Yangi bemorlar` (odatdagi `Card` foni, ikkinchi darajali vizual og'irlik).
  3. **Qarz kartasi — `Umumiy qarz (hozir)`** (`xl=8`): qarz > 0 bo'lsa `colorError` urg'usi.
- **Qabullar holati bloki:** `Qabullar holati · jami N` sarlavhasi ostida 6 ta `StatusTag` (`SCHEDULED`, `ARRIVED`, `IN_PROGRESS`, `COMPLETED`, `NO_SHOW`, `CANCELLED`).

### 1.2 Grafik va shifokorlar jadvali

- **30 kunlik tushum grafigi (`Recharts` `BarChart`, balandligi `260 px`):**
  - Qatlamli ustunlar (`stackId`): `Naqd` (`#15803D`), `Karta` (`#1D4ED8`), `O'tkazma` (`#6D28D9`).
  - **O'q formati (`shortMoney`):** `1 200 000` → **`1,2 mln`**, `350 000` → **`350 ming`**.
  - **Tooltip (`fullMoney`):** to'liq summa (`1 200 000 so'm`) kun kesimida.
  - **Ma'lumot yo'q holati:** grafik o'rnida `Empty` ("Tanlangan davrda ma'lumot yo'q").
- **Shifokorlar bo'yicha bugungi qabullar jadvali:** Shifokor (`Badge` rangi bilan), jami qabullar, yakunlangan, kutmoqda/qabulda.

---

## 2. Hisobotlar (`/reports` · `ADMIN`, `CASHIER`)

- **Rol cheklovi:** `ADMIN` 3 ta tabni ko'radi; `CASHIER` faqat `"Qarzdorlar"` tabini ko'radi.
- **3 ta tab (`Tabs`):**
  1. **`Kunlik tushum`** (`ADMIN`): `DatePicker.RangePicker` (tayyor variantlar: *Bu hafta*, *Bu oy*, *O'tgan oy*, *Oxirgi 30 kun*) + **"Excel"** tugmasi (`DownloadOutlined`, `format=xlsx`), qatlamli `BarChart` + jadval va `"Jami"` qatori.
  2. **`Shifokorlar`** (`ADMIN`): `RangePicker` + **"Excel"**, ustunlar: Shifokor, Tashriflar, Hisoblangan summa, Ulush (hisoblangan), Tushgan summa, Ulush (tushgan). Har bir ulush ustuni nomida `QuestionCircleOutlined` bilan `Tooltip` tushuntirishi bor.
  3. **`Qarzdorlar`** (`ADMIN`, `CASHIER` — `DebtorsTable`): qarz bo'yicha kamayish tartibida, telefon (`tel:` havola), oxirgi tashrif, **"Excel"** tugmasi.

---

## 3. Holatlar katalogi (`07 Holatlar katalogi`)

Barcha sahifalarda bir xil qo'llaniladigan 7 ta tizimli holat ([matnlar.md](matnlar.md) 3 va 4-bo'limlar bilan mos):

| # | Holat | Komponent | Sarlavha va izoh (o'zbekcha lotin) | Keyingi harakat tugmasi |
| --- | --- | --- | --- | --- |
| 1 | **Yuklanmoqda** | `Skeleton` / `Spin` | Sahifa yoki jadval tuzilmasiga mos kulrang bloklar (ekran sakramasligi uchun) | `—` |
| 2 | **Bo'sh ro'yxat** | `EmptyState` | *"Hozircha bemorlar yo'q — Birinchi bemorni qo'shish uchun tugmani bosing"* | `+ Yangi bemor` (yoki mos yaratish tugmasi) |
| 3 | **Qidiruv natijasiz** | `EmptyState` | *"Hech narsa topilmadi — So'rov yoki filtrlarni o'zgartirib ko'ring"* | `Filtrni tozalash` |
| 4 | **Ruxsat yo'q (`403`)** | `Result status="403"` | *"Bu bo'limga ruxsatingiz yo'q — Sizda bu bo'limni ko'rish yoki bu amalni bajarish huquqi yo'q"* | `Bosh sahifaga` |
| 5 | **Topilmadi (`404`)** | `Result status="404"` | *"Sahifa topilmadi — Bunday sahifa yo'q yoki manzil noto'g'ri yozilgan"* | `Bosh sahifaga` |
| 6 | **Internet yo'q** | `ErrorState` | *"Internet bilan aloqa uzildi. Ulanishni tekshirib qayta urining."* | `Qayta urinish` |
| 7 | **Server xatosi (`500`)** | `ErrorState` | *"Xatolik yuz berdi — Serverda kutilmagan xatolik yuz berdi. Birozdan keyin qayta urining."* | `Qayta urinish` |

---

## 4. Figma sahifalari

- **`05 Ekranlar`:** `05-dashboard-hisobotlar.svg` (Dashboard va Hisobotlar ekranlari, `shortMoney` grafik va `Excel` tugmasi).
- **`07 Holatlar katalogi`:** `07-holatlar-katalogi.svg` (yuqoridagi 7 ta holatning barchasi matnlari va tugmalari bilan).
