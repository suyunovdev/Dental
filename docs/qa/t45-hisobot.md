# T-45 — Tibbiy karta testlari: yakuniy hisobot

Sana: 18.12.2026 (lokal qism: 16.12.2026, staging API va brauzer: 18.12.2026)  
Shoxa: `feature/T-45-tibbiy-karta-testlari` (asos: `main` = `f9f0eb7`) · Mas'ul: Diyorbek (QA)

Maqsad: T-37 (tish formulasi), T-38 (tashrif), T-40 (fayllar) va T-45 (tibbiy karta,
allergiya, rollar) bo'yicha avtomatik va staging tekshiruvlari. Keyslar:
`docs/qa/keyslar/medical-cards.md`. API skripti: `docs/qa/t45-api-check.mjs`.

Holat: **Bajarildi** — lokal avtomatik testlar, staging API skripti (`28/28 PASS`) va staging brauzer UI tekshiruvlari o'tkazildi. Topilgan konfiguratsiya/UI tafovutlari 4-bo'limda qayd etilgan.

---

## 1. Avtomatik testlar (16.12, lokal, `main` asosida)

### Backend — birlik (unit) testlar

`cd Dental/backend; npx vitest run src/visits src/treatment-plans src/dental-chart src/auth/medical-access.service.spec.ts src/files`

| Fayl | Testlar | Natija |
| --- | :---: | :---: |
| `src/dental-chart/dental-chart.service.spec.ts` | 6 | ✅ |
| `src/dental-chart/fdi.spec.ts` (FDI tish raqamlari) | 11 | ✅ |
| `src/visits/visits.service.spec.ts` | 9 | ✅ |
| `src/treatment-plans/treatment-plans.service.spec.ts` | 8 | ✅ |
| `src/auth/medical-access.service.spec.ts` | 5 | ✅ |
| `src/files/file-type.spec.ts` | 3 | ✅ |
| **Jami** | **42** | ✅ |

### Backend — e2e testlar

`cd Dental/backend; npx vitest run --config ./vitest.config.e2e.ts test/dental-chart.e2e-spec.ts test/files.e2e-spec.ts test/rbac.e2e-spec.ts`

| Fayl | Nima tekshiradi | Testlar | Natija |
| --- | --- | :---: | :---: |
| `test/dental-chart.e2e-spec.ts` | T-37: 32 doimiy + 20 sut tishi, noto'g'ri raqam → 400, tashrifda tish bilan/xizmat qo'shish, tishsiz tashrif, tashrifni yakunlash, ruxsat matritsasi (shifokor faqat o'z bemori) | 13 | ✅ |
| `test/files.e2e-spec.ts` | T-40: fayl turi (`415`), hajm (`413`), filtr, o'chirish | 5 | ✅ |
| `test/rbac.e2e-spec.ts` | Rol cheklovlari (registrator/kassir tibbiy API'ga kira olmaydi) | 18 | ✅ |

### Frontend — birlik testlar

`cd Dental/frontend; npx vitest run src/app/menu.test.ts src/app/routes.test.ts src/api/patients.test.ts`

| Fayl | Nima tekshiradi | Testlar | Natija |
| --- | --- | :---: | :---: |
| `src/app/menu.test.ts` | Rolga qarab menyu: registrator/kassirda tibbiy bo'limlar yo'q | 9 | ✅ |
| `src/app/routes.test.ts` | Tibbiy marshrutlar rollar bo'yicha himoyalangan | 2 | ✅ |
| `src/api/patients.test.ts` | Bemor API chaqiruvlari | 4 | ✅ |

---

## 2. Staging API tekshiruvi (18.12.2026)

Muhit: `https://dental.84-46-252-77.sslip.io` (`/api/health` → `{"status":"ok","db":"ok"}`).  
Buyruq: `node docs/qa/t45-api-check.mjs` (parollar muhit o'zgaruvchilaridan berildi, faylga yozilmadi).

**Natija:** **28 ta tekshiruvdan 28 tasi PASS, FAIL 0** (`patient=3`, `doctorPatient=3`, `foreignPatient=4`, `doctor=dr_jasur`).

- **Tish formulasi (`MED-001`..`005`):** tokensiz → `401`, registrator/kassir → `403`, admin → `200`, `41`-tish tarixi → `200`, `19`-tish tarixi va yozish → `400 VALIDATION_ERROR`, admin tish yozishga urinishi → `403`.
- **Tashriflar va rollar (`MED-006`..`010`):** tokensiz → `401`, registrator/kassir `/patients/:id/visits` va `/visits/:id` → `403`, shifokor o'z tashrifini ko'radi → `200`, kassir hisobida (`GET /visits/:id/bill` → `200`) `diagnosis` va `complaint` maydonlari yo'q.
- **Davolash rejasi (`MED-011`..`014`):** registrator/kassir → `403`, admin ro'yxat → `200`, admin reja tuzishga urinishi → `403`, mavjud bo'lmagan reja → `404`.
- **Fayllar (`MED-015`..`019`):** tokensiz `/files/1/content` → `401`, registrator/kassir → `403`, `.exe` fayl → `415 FILE_TYPE_NOT_ALLOWED`, `dr_jasur` o'ziga tegishli bo'lmagan bemorga (`id=4`) fayl yuklashi → `403`.
  - **Hajm chegarasi (`MED-018`) kuzatuvi:** staging limiti `20 MB` qilib sozlangan (`16 MB` PDF → `201 Created` kutilganidek). `20 MB` da esa Nginx (`deploy/nginx.conf`: `client_max_body_size 20m`) JSON `FILE_TOO_LARGE` o'rniga HTML `413 Request Entity Too Large` qaytaradi. Sinov fayllari test oxirida `DELETE /files/:id` bilan tozalandi.

---

## 3. Staging brauzer (UI) tekshiruvi (18.12.2026)

Brauzerda 3 ta rol (`dr_jasur`, `receptionist`, `dr_nodira`) bilan tekshirildi:

| # | Tekshiruv | Keyslar | Natija | Kuzatilgan holat |
| --- | --- | --- | :---: | --- |
| 1 | Tibbiy karta: 32 doimiy + 20 sut tishi, 9 ta holat rangi, tish tarixi | `TC-MED-001`..`003` | ✅ | `/patients/3` → `"Doimiy (11–48)"` va `"Sut (51–85)"` chizildi; 16-tish bosilganda `"Tish 16 — tarix"` ochildi |
| 2 | Tashrif (`/visits/1`): xizmat qo'shish va olib tashlash | `TC-MED-004`, `TC-MED-005` | ✅ | `"Birlamchi stomatologik ko'rik"` (`50 000 so'm`) qo'shildi (`200`) va olib tashlandi (`200`); tashrif `Ochiq` qoldirildi |
| 3 | Tashxissiz yakunlashga urinish | `TC-MED-006` | ✅ | `"Tashrifni yakunlash"` → `422` va `"Tashxis kiritilmagan"` xabari chiqdi |
| 4 | Allergiya kiritish va tashrif sahifasida ogohlantirish | `TC-MED-016` | ✅ | `"Penitsillin"` saqlangach `/visits/1` da qizil `"Diqqat! Bemor allergiyasi / muhim kasalligi: Penitsillin"` banneri chiqdi (keyin tozalandi) |
| 5 | Registratorda tibbiy tablar va `/visits/1` yopiqligi | `TC-MED-017` | ✅ | `/patients/3` da faqat `Umumiy`, `Qabullar`, `Balans` ko'rindi; `/visits/1` ga kirganda `"Bu bo'limga ruxsatingiz yo'q"` chiqdi |
| 6 | Fayl yuklash (`t45-xray.png`) va chiqqandan keyin URL → `401` | `TC-MED-011`, `TC-MED-015` | ✅ | Yuklash `201` (ID `22`, keyin o'chirildi), preview `200`; `logout` dan keyin `/api/files/22/content` → `401 UNAUTHORIZED` |
| 7 | Boshqa shifokor (`dr_nodira`) `/visits/1` sahifasini ochishi | `TC-MED-018` | ⚠️ | Bemor `3` da `dr_nodira` ning qabuli (`id=48`) borligi sababli `arxitektura.md` 9-bo'limga ko'ra **o'z bemori** hisoblanadi: `GET /visits/1` → `200` (**faqat ko'rish rejimi**, barcha maydon/tugmalar bloklangan: `"Tashrifni faqat uning shifokori yuritadi — siz ko'rish rejimidasiz"`). Begona bemor (`id=4`) uchun API `403` beradi |

---

## 4. Topilgan tafovutlar va kuzatuvlar (Kritik xato yo'q)

1. **O'rta — `20 MB` va undan katta faylda JSON `FILE_TOO_LARGE` o'rniga Nginx HTML `413` qaytishi:** staging'da fayl limiti `20 MB` (`16 MB` → `201` kutilganidek), lekin `20 MB` dan katta so'rovni Nginx (`deploy/nginx.conf`: `client_max_body_size 20m`) backend'gacha yetkazmay HTML `413 Request Entity Too Large` qaytaradi.
2. **Past — Allergiya tozalanganda banner yangilanishi:** `dr_jasur` `/patients/3` da allergiyani bo'shatib saqlagandan keyin sahifa sarlavhasidagi qizil allergiya banneri F5 bilan yangilamaguncha ko'rinib turdi.
3. **Eslatma (`TC-MED-018`):** Bemor bilan hech qanday qabuli/tashrifi bo'lmagan shifokor `403 FORBIDDEN` oladi (`MED-019` tasdiqladi); agar bemorda 2-shifokorning qabuli bo'lsa, `api.md` 4.7 ga ko'ra u tashrifni **faqat ko'rish (read-only)** rejimida ochadi, tahrirlay olmaydi.

---

## 5. Xatolar (GitHub issue)

- **Issue #70** (*O'rta*): `20 MB` va undan katta faylda JSON `FILE_TOO_LARGE` o'rniga Nginx HTML `413` qaytadi (`deploy/nginx.conf`: `client_max_body_size 20m`).
- **Issue #71** (*Past*): bemor kartasida allergiya tozalangach (`allergies: null`) sarlavhadagi qizil allergiya banneri F5 bosilmaguncha qoladi.
