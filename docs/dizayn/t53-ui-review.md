# T-53: Dizayn tekshiruvi (UI review): natija va tuzatishlar ro'yxati

> **Holat:** v1.0 (23.12.2026) · **Muallif:** Sanjar (Dizayner) · **Kimga:** Jahongir (T-57), Nurmuhammad (T-59)
> **Asos:** [tokenlar.md](tokenlar.md), [matnlar.md](matnlar.md), [t25](t25-taqvim-va-karta.md), [t34](t34-tish-va-kassa.md), [t44](t44-dashboard-va-holatlar.md), [ekranlar.md](ekranlar.md)

## 1. Qanday tekshirildi

| | |
| --- | --- |
| Versiya | `main` `cf56dff` (23.12.2026), lokal stack |
| Ma'lumot | Faqat **soxta seed** ma'lumot: 50 ta bemor, 4 ta shifokor, bugungi kun uchun 13 ta qabul (har holatdan), 6 ta tashrif, to'lovlar. Haqiqiy bemor ma'lumoti ishlatilmagan |
| Rol | `ADMIN`. Tashrif sahifasi ko'rish rejimida ochilgan |
| O'lchamlar | **1440 × 900** (desktop, registrator) va **1024 × 768** (planshet, shifokor) |
| Ekranlar | Kirish, Bosh sahifa, Qabul taqvimi, Bugungi navbat, Bemorlar, Yangi bemor oynasi, Bemor kartasi, Tashrif, Kassa, Hisobotlar, Xizmatlar va narxlar, Xodimlar: jami 12 ta ekran, 2 ta o'lchamda 23 ta skrinshot (Kirish faqat desktop'da) |
| Matnlar | `frontend/src` da kirill harfi qidirildi: **topilmadi** ✅. Atamalar matnlar.md 1-bo'lim bilan solishtirildi |

> Figma fayli repoda yo'q. Shuning uchun har issue'dagi «dizayn nima deydi» havolasi Figma kadrlarini tavsiflaydigan spetsifikatsiya bo'limiga olib boradi.

## 2. Farqlar ro'yxati

Ustuvorlik: **albatta tuzatiladi** (`yuqori` belgisi) yoki **yaxshi bo'lardi** (`past` belgisi). Hamma issue'larda `ui-review` belgisi bor.

| # | Ekran | Farq | O'lcham | Ustuvorlik | Kimga | Holat |
| --- | --- | --- | --- | --- | --- | --- |
| [#62](../../../../issues/62) | Modallar | «Bekor qilish» o'rniga «Yopish» | hammasi | albatta | T-57 | ✅ yopilgan |
| [#63](../../../../issues/63) | Bemorlar | «F.I.O» o'rniga «F.I.Sh.» | hammasi | albatta | T-57 | ✅ yopilgan |
| [#64](../../../../issues/64) | Tashrif, kassa | Telefon `+998909000183` ko'rinishida, formatlanmagan | hammasi | albatta | T-57 | ⏳ #90 da (approve bor) |
| [#66](../../../../issues/66) | Select, modal | Narx formati turlicha | hammasi | yaxshi bo'lardi | T-57 | ✅ #87 bilan yopildi |
| [#73](../../../../issues/73) | Bosh sahifa | «Yakunlangan tashriflar» 2 qatorga tushadi | 1280 | yaxshi bo'lardi | T-59 | ✅ yopilgan |
| [#93](../../../../issues/93) | Qabul taqvimi | Kartochkada qabul vaqti kesiladi (`15:00–`), `nowrap/ellipsis` va `Tooltip` yo'q | 1024 | **albatta** | T-57 | 🆕 ochiq |
| [#94](../../../../issues/94) | Kassa | Summa 2 qatorga bo'linadi (`3 900 000` / `so'm`), «Qarz» qizil emas | 1024 / hammasi | **albatta** | T-57 | 🆕 ochiq |
| [#95](../../../../issues/95) | Bemorlar | «Tahrirlash» kesiladi, «Arxiv» ko'rinmaydi | 1024 | **albatta** | T-59 | 🆕 ochiq |
| [#96](../../../../issues/96) | Bosh sahifa | «Umumiy qarz» kartasi yolg'iz qatorga tushadi | 1024 | yaxshi bo'lardi | T-59 | 🆕 ochiq |
| [#97](../../../../issues/97) | Bugungi navbat | `261 daq`, qator boshida `· 2-kreslo`, «Bekor» tugmasi tushib qoladi | 1440 | yaxshi bo'lardi | T-59 | 🆕 ochiq |
| [#98](../../../../issues/98) | Matnlar | Telegram tegi, «To'lash»/«To'lov», «Excel»/«Excel yuklash», `—`/`0 so'm` | hammasi | yaxshi bo'lardi | T-57 + dizayner | 🆕 ochiq |

**Jami:** 11 ta issue. 5 tasi yopilgan yoki tuzatilyapti (#64 #90 da). 6 tasi yangi: 3 tasi «albatta», 3 tasi «yaxshi bo'lardi».

## 3. Mos chiqqanlar (tuzatish shart emas)

- Planshetda (`≤ 1024 px`) yon menyu 80 px gacha yig'iladi, tugmalar 40 px ga kattalashadi (tokenlar.md, `controlHeightLG`) ✅
- Taqvim: ish vaqtidan tashqari kataklar kulrang, `IN_PROGRESS` to'q fonda, `COMPLETED` xira, `ARRIVED` qalin sariq chegarada (t25, 2-bo'lim) ✅
- Bosh sahifa: «Sof tushum» asosiy rangdagi katta karta, qarz qizil, 6 ta holat tegi, grafik o'qida `14 mln` formati (t44, 1.1–1.2) ✅
- Tashrif: FDI formulasi doimiy/sut almashtirgichi bilan, 9 holat kod va rang bilan. Shifokor bo'lmagan foydalanuvchiga «ko'rish rejimi» ogohlantirishi chiqadi ✅
- Yangi bemor oynasi: `+998` prefiksli telefon, «Yopish» / «Bemor qo'shish» tugmalari, allergiya izohi qizil (matnlar.md, 2 va 5-bo'lim) ✅
- Pastki o'ng burchakdagi dumaloq tugma (TanStack devtools) faqat `npm run dev` da chiqadi, staging va production'da yo'q. Bu farq emas.

## 4. Keyingi qadam

1. **Jahongir (T-57):** avval #93 va #94 (albatta), keyin #98. #94 bitta joyda tuzatiladi: `MoneyText` ga `nowrap` qo'shilsa, hamma jadvalga ta'sir qiladi.
2. **Nurmuhammad (T-59):** #95 (albatta), keyin #96 va #97. T-59 «done» turibdi, lekin 1024 px dagi #95 uning qabul mezoniga («asosiy ekranlar planshetda qulay ishlaydi») kiradi.
3. **Dizayner:** #98 dagi ikki bahsli matn bo'yicha qaror qabul qiladi («To'lash» yoki «To'lov», «Excel» yoki «Excel yuklash») va matnlar.md ni yangilaydi.
4. Tuzatilgan har issue staging'da 1024 va 1440 px da qayta tekshirilib yopiladi.
