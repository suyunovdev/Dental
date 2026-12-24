# T-64: Demo taqdimot va ekran rasmlari

> **Holat:** v1.0 (23.12.2026) · **Muallif:** Sanjar (Dizayner) · **Kimga:** Ilyos (T-65, klinikaga taqdimot)

| Fayl | Nima |
| --- | --- |
| [`taqdimot.pdf`](taqdimot.pdf) | 12 slayd, 1920 × 1080. Klinikada ko'rsatish uchun shu fayl |
| [`taqdimot.html`](taqdimot.html) | PDF manbasi. Brauzerda ochiladi, slaydlar oyna eniga moslanadi |
| [`rasmlar/`](rasmlar) | Ekran rasmlari: har rol uchun 1–2 ta, 1440 px (bittasi 1024 px planshet) |

## Slaydlar

1. Sarlavha
2. Muammo: qog'oz jurnal va Excel (qabul, tibbiy karta, qarz, rahbar hisoboti)
3. Yechim: bemorning yo'li (qabul → keldi → tashrif → to'lov → hisobot)
4. Registrator: qabul taqvimi
5. Registrator: bugungi navbat va qabulga yozish
6. Shifokor: ish stoli
7. Shifokor: tashrif va tish formulasi (planshetda ham)
8. Kassir: to'lov qabul qilish
9. Rahbar: bosh sahifa va hisobotlar
10. Ishonchlilik: rollar, audit, backup, parollar, HTTPS, tekshirilgan yangilanish
11. **Natija: pilot raqamlari uchun bo'sh joy.** Raqamlarni Ilyos 28.12 dan keyin beradi
12. Keyingi versiya: ombor, laboratoriya, onlayn to'lov va avans, bemor ilovasi, filiallar, planshet sayqali

## Ma'lumot xavfsizligi

- Rasmlar **lokal stack'da** olingan: `main` 2bee737, production build. Ma'lumot faqat `backend/prisma/seed.ts` dan, faker bilan yaratilgan soxta bemorlar (`+998 90 900 …` raqamlari). Bugungi qabullar, tashriflar va to'lovlar ham shu soxta bemorlarga lokal API orqali yozilgan.
- TZ'da «staging'dagi soxta ma'lumot» deyilgan. Lokal stack'da xuddi shu seed ishlatiladi, staging'ga kirish esa kerak bo'lmadi.
- **Production'dan (dental.zyron.uz) birorta ham rasm olinmagan.** Unda haqiqiy bemorlar bor, ularning ma'lumoti tibbiy sir.
- Xodim ismlari (Adminbek Rahbarov, Munira Registratorova, Dr. Jasur Aliyev va boshqalar) ham seed'dagi soxta ismlar.

## Pilotdan keyin yangilash (11-slayd)

1. `taqdimot.html` da `<!-- 11. Natija -->` bo'limidagi uchta `—` o'rniga raqamlarni yozing, `.note` qatorini o'chiring.
2. PDF'ni qayta yarating: Chrome'da `taqdimot.html` ni oching → Chop etish → «PDF sifatida saqlash», qog'oz o'lchami avtomatik 1920 × 1080, «Fon grafikasi» yoqilgan bo'lsin.

## Qilinmagan

- 2–3 daqiqalik ekran yozuvi (ixtiyoriy band) tayyorlanmadi. Kerak bo'lsa, shu soxta ma'lumot bilan «bemorni yozish → tashrif → to'lov» oqimi yoziladi.
