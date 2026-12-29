# T-62 — Klinikada pilot sinov rejasi

- **Tuzilgan sana:** 21.12.2026
- **Mas'ullar:** Diyorbek (QA/DevOps, joyida), Ilyos (PM, joyida)
- **Manba:** `docs/tz/diyorbek-qa-devops.md` → T-62; `docs/qa/t54-hisobot.md` §7
- **Yangilangan:** 28.12.2026 — 1-bo'lim: 1-kun 04.01.2027, 2-kun 05.01.2027 (ustoz qarori), zaxira kun `___`; 3-bo'lim hozirgi holatga moslandi (tiklash sinovi [x], T-61 staging sinovi, #91 dan keyingi Deploy Production, T-63 va akkauntlar); yakuniy hisobot shabloni qo'shildi: `docs/qa/t62-yakuniy-hisobot.md`; #91 tekshiruvi pilotdan oldingi Deploy Production'ga ko'chirildi (T-61 uchun #108 prod'da bo'lishi shart)
- **Oldingi yangilanish:** 27.12.2026 — ustoz ko'rigi: 3-bo'limni hozirgi holatga moslash va yakuniy hisobot shabloni; 25.12.2026: pilot label [x], `pilot.yml` issue shabloni, T-60 runbook haqiqatga moslandi (tiklash sinovi, monitoring, 1/6/9-bo'limlar)
- **Holat:** sanalar ustoz tomonidan tasdiqlangan, Ilyos ko'rigida

## 1. Maqsad va sanalar

Maqsad: klinika xodimlari **haqiqiy ish kunida** tizimda kunlik ishni (qabul
yozish, tashrif, to'lov, hisobot) mustaqil bajara oladimi — shuni tekshirish.

| Kun | Sana | Nima bo'ladi |
| --- | --- | --- |
| 1-kun | 04.01.2027 (Du) | To'liq kun, **qog'oz jurnal parallel** yuritiladi |
| 2-kun | 05.01.2027 (Se) | To'liq kun, qog'oz jurnal faqat zaxira sifatida |
| 3-kun (zaxira) | ___ (ustoz belgilaydi) | Faqat 1–2-kunda topilgan muammo qayta tekshiriladi |

Eslatma: **1-kun sanasi 04.01.2027, 2-kun sanasi 05.01.2027 — ustoz qarori**
(28.12.2026); zaxira kun sanasini ustoz keyin aytadi (`___`). Pilot 04.01.2027 da
boshlanishi uchun production shu kungacha to'liq tayyor bo'lishi shart
(T-60, T-61, T-63). Kechiksa — Ilyos bilan yangi sana belgilanadi, reja o'zgarmaydi.
Kunlik ish vaqti: klinika ish boshlashidan 30 daqiqa oldin kelib tayyorgarlik
ko'riladi, oxirgi bemordan keyin 15 daqiqa saralash.

## 2. Kim qayerda

| Kim | Joyi | Vazifasi |
| --- | --- | --- |
| Diyorbek | Klinikada, resepshn yonida | Kuzatish, issue yozish, xodimga yordam |
| Ilyos | Klinikada | Xodimlar bilan kelishuv, kunlik saralash, qarorlar |
| Backend navbatchi — @ezgutechezgutech | Telefonda / onlayn | Pilot kunlari savol-javob, kritik tuzatish |
| Backend navbatchi — @khujayev13 | Telefonda / onlayn | Pilot kunlari savol-javob, kritik tuzatish |
| Klinika administratori | Klinikada | Xodimlarni tizimga kiritish, akkauntlar |

## 3. Boshlashdan oldin (26.12 gacha bajarilgan bo'lishi shart)

- [x] T-60 yopilgan: production ishlayapti, domen + SSL, `version == SHA`
  — 23.12.2026: klinika versiyasi production'ga chiqdi, `health`da `version` aynan deploy SHA'siga teng
  — Eslatma: o'sha kungi Deploy Production run'i GitHub'da «failure» bo'lib ko'rindi —
  xato serverdagi deploy yoki backup'da emas, oxirgi health tekshiruv qadamidagi bash tirnog'ida edi.
  #91 da tuzatildi. **#91 merge bo'lgach, keyingi deploy yashil o'tishi kerak** (shuni tekshirish kerak).
  - [ ] #91 merge'idan keyin Deploy Production yashil o'tdi — 28.12 holat: #91 (`6b82f68`, 24.12) merge qilingan, lekin shundan keyin Deploy Production umuman ishga tushmagan; birinchi production deploy hali oldinda. **Pilotdan oldingi Deploy Production'da** tekshiriladi (rollback sinovidan keyingi qaytishda emas): T-61 importi uchun #108 prod'da bo'lishi shart, T-61 esa pilotdan oldin yopiladi (runbook 10-bo'lim)
- [x] GitHub'da `production` environment ochilgan: Deploy Production faqat `main`dan va ustoz tasdiqlagandan keyin ishga tushadi
  — 23.12.2026: ustoz tasdig'i bilan birinchi marta ishladi; deploy oldidan backup olindi
- [x] T-60: kunlik backup cron ishlaydi (23.12.2026 dan yoqilgan, har kuni soat 03:00, Toshkent)
- [x] T-60: backup'dan tiklash sinovi o'tkazilgan — **25.12.2026, MOS KELDI** (`db_20261225_030001_daily.dump` va `uploads_20261225_030001_daily.tar.gz` tiklandi, prod raqamlari mos keldi, runbook §7.1)
  — 26.12.2026: tuzatilgan skript bilan takroriy sinov — backup 2 soniyada tiklandi, lekin prod raqamlari berilmagani uchun taqqoslash o'tkazilmadi (runbook §7.1)
- [ ] T-61 yopilgan: xizmatlar, narxlar, xodimlar, kreslolar, boshlang'ich bemorlar kiritilgan
  — 25.12.2026: import skripti staging'da sinovdan o'tdi (sinov ma'lumotlari bilan); haqiqiy klinika ma'lumotlarini production'ga **ustoz kiritadi** — shuning uchun hali `[ ]`. Shart: importdan oldin PR #108 production'ga chiqarilgan bo'lishi kerak (pilotdan oldingi Deploy Production)
- [ ] T-63: har rol o'qitilgan (admin, resepshn, kassir, shifokor) — 28.12 holat: o'qitish hali o'tkazilmagan
- [ ] Har bir xodimga akkaunt berilgan, vaqtinchalik parol **birinchi kirishda almashtiriladi** — 28.12 holat: akkauntlar hali berilmagan (T-63 bilan birga)
- [ ] Klinikada internet va kamida 2 ta planshet/kompyuter tayyor (1024×768 tekshirilgan)
- [ ] Zaxira yo'l kelishilgan: qog'oz jurnal qanday yuritiladi (5-bo'lim)
- [x] GitHub'da `pilot` belgisi (label) yaratilgan va issue shabloni tayyor
  — 25.12.2026: `pilot` label bor; `.github/ISSUE_TEMPLATE/pilot.yml` qo'shildi — `labels: ["pilot"]`, vaqt va rol (plus qurilma, jiddiylik) maydonlari bilan. Issue shu shablon bilan ochiladi

## 4. Qamrov — har rol nima qilishi kerak

| Rol | 1-kun vazifasi (haqiqiy ish) | Muvaffaqiyat belgisi |
| --- | --- | --- |
| Resepshn | Yangi bemor ochish, qabul yozish, bemorni kelgan deb belgilash | Bemor qidiruvda topiladi, qabul taqvimda ko'rinadi |
| Shifokor | O'z ish stolidan tashrifni ochish, xizmat qo'shish, tashrifni yakunlash | Tashrif «yakunlandi», hisob kassaga tushadi |
| Kassir | To'lov qabul qilish (naqd/karta/o'tkazma), chegirma, qaytarish, kunlik hisobot | Kunlik jadvaldagi summa qo'lda hisoblangan summa bilan mos |
| Admin | Xodim/rol, xizmat narxi, kreslolar, hisobotlarni ko'rish | O'zgarish darhol boshqa ekranda ko'rinadi |

Har bir rol kamida **bitta to'liq kunlik oqimni** boshidan oxirigacha yolg'iz
bajaradi (Diyorbek aralashmaydi, faqat kuzatadi).

## 5. Zaxira yo'l (1-kuni majburiy)

- 1-kun hamma qabul **qog'oz jurnalga ham** yoziladi (parallel).
- Tizim ishlamay qolsa yoki xodim qotib qolsa — bemor qog'oz bilan davom etadi,
  keyin tizimga kiritiladi. Ma'lumot yo'qolmaydi.
- 2-kundan boshlab qog'oz jurnal faqat zaxira sifatida yuritiladi.
- Iloji bo'lsa: pilotdan oldingi kechada backup olinib, tiklash bir marta
  sinab ko'riladi (runbook §tiklash).

## 6. Pilot paytida tartib

1. **Har muammo — GitHub issue'ga.** Yoziladigan narsalar: vaqt, rol, nima
   qildi, nima bo'ldi, kutilgan natija, jiddiylik. Label: `pilot`.
2. **Jiddiylik:** Kritik (ish to'xtaydi) / O'rta (vaqtincha yo'l bor) /
   Past (kosmetik). Kritik bo'lsa — Darhol Ilyosga aytiladi.
3. **Kunlik saralash (15 daqiqa):** kun oxirida Diyorbek + Ilyos issue'larni
   ko'rib chiqadi: tuzatish kerakmi, kim qiladi, qaysi kunga.
4. **Production'ga o'zgartirish:** faqat **kritik** tuzatish, faqat **Ilyos
   ruxsati** va **ustoz tasdig'i** bilan: tuzatish `main`ga merge qilinadi,
   keyin `Deploy Production` ishga tushadi (GitHub `production` environment
   faqat `main`dan va tasdiqdan keyin ruxsat beradi). Klinikaga faqat
   **staging'da ishlab turgan commit** chiqadi va **har deploy oldidan
   avtomatik backup** olinadi (sozlandi: 23.12.2026). Boshqa tuzatishlar
   pilotdan keyin.
5. Kunlik qisqa yozuv: `## 7` jurnalga 3 qator (nima bo'ldi, nechta issue,
   kayfiyat).

## 7. Kunlik jurnal shabloni

| Vaqt | Rol | Nima bo'ldi | Jiddiylik | Issue № |
| --- | --- | --- | --- | --- |
|  |  |  |  |  |

Kun oxiri xulosasi (har kun 3 qator):
- Tizimda yozilgan qabullar: ___ ta (qog'ozda: ___ ta)
- Ochiq issue: kritik ___ / o'rta ___ / past ___
- Xodimlar kayfiyati (1–5): ___

## 8. O'lchanadigan narsalar

| Ko'rsatkich | Qanday o'lchanadi | Maqsad |
| --- | --- | --- |
| Tizimda yozilgan qabullar | Hisobotdagi son ÷ qog'oz jurnaldagi son | ≥ 95% |
| Qabul yozish vaqti | Bir bemorga o'rtacha (qo'l soati, 10 marta) | ≤ 2 daqiqa |
| Kiritilgan to'lovlar | Kassa jurnalidagi to'lovlar soni | 100% |
| Xatolar / issue soni | GitHub `pilot` label | Kritik 0 ta ochiq qolmasin |
| Ma'lumot yo'qolishi | Backup va qog'oz solishtirish | 0 ta holat |
| Xodimlar fikri | 5 savol (9-bo'lim) | Har savolga ≥ 4/5 |

## 9. Xodimlar so'rovi (har xodimga, 3-kun oxirida, anonim)

1. Tizimda ishlash osonmi? (1–5)
2. Qaysi joy eng ko'p vaqt oldi?
3. Nima qo'shilsa ishingiz osonlashadi?
4. Tizimga ishonasizmi (ma'lumot saqlanadi, hisobot to'g'ri)? (1–5)
5. Qog'ozga qaytishni xohlaysizmi? Nega?

## 10. Yakuniy hisobot (1 bet, 30.12 gacha Ilyosga)

Tuzilishi: nima ishladi (raqamlar bilan) · nima muammo bo'ldi (issue
ro'yxati va holati) · xodimlar fikri (5 savol) · tavsiya (tizimni to'liq
joriy etish / tuzatib qayta sinash / to'xtatish).

Shablon: [`docs/qa/t62-yakuniy-hisobot.md`](t62-yakuniy-hisobot.md) — raqamlar pilotdan keyin to'ldiriladi.

## 11. Qabul mezonlari (TZ)

- [ ] Xodimlar tizimda kunlik ishni bajara oldi
- [ ] Pilot jurnali va yakuniy hisobot Ilyosga berilgan
- [ ] Pilot davomida ma'lumot yo'qolmagan (kunlik backup ishlagan)

## 12. Risklar va choralar

| Risk | Chora |
| --- | --- |
| Internet uziladi | Qog'oz jurnal (5-bo'lim), mobil hotspot zaxira |
| Xodim tizimga o'rganmagan | O'qitish (T-63) pilotdan oldin; 1-kuni Diyorbek yonida |
| Kritik xato | Ilyos ruxsati bilan tez tuzatish; kerak bo'lsa rollback (runbook) |
| T-60/T-61 kechikadi | Sanalar Ilyos bilan qayta belgilanadi, qamrov o'zgarmaydi |
| PAY-014 (issue #75) | PR #79 merge qilindi, #75 yopildi ✅ |
