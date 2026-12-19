// T-54 staging API regressi: to'lov, chegirma, qaytarish, chek, hisobotlar, rol matritsasi
// Ishlatish (PowerShell):
//   $env:STAGING_ADMIN_PASSWORD='...'; $env:STAGING_RECEPTIONIST_PASSWORD='...'
//   $env:STAGING_CASHIER_PASSWORD='...'; $env:STAGING_DOCTOR_PASSWORD='...'
//   node docs/qa/t54-api-check.mjs
// Test haqiqiy staging ma'lumotini yaratadi: yangi bemor "TestT54 To'lov", qabul + tashrif,
// to'lov/qaytarish yozuvlari. To'lov o'chirilmaydi (TC-PAY-021), shuning uchun ular bugungi
// hisobotda qoladi. Chegirma oxirida 10% ga, qarz esa 0 ga tushiriladi.

const BASE = process.env.STAGING_URL || 'https://dental.84-46-252-77.sslip.io';
const API = `${BASE}/api`;
const DOCTOR_USER = process.env.STAGING_DOCTOR_USERNAME || 'dr_jasur';
const ENV_NAMES = {
  admin: 'STAGING_ADMIN_PASSWORD', receptionist: 'STAGING_RECEPTIONIST_PASSWORD',
  cashier: 'STAGING_CASHIER_PASSWORD', [DOCTOR_USER]: 'STAGING_DOCTOR_PASSWORD',
};
const PWD = {
  admin: process.env.STAGING_ADMIN_PASSWORD,
  receptionist: process.env.STAGING_RECEPTIONIST_PASSWORD,
  cashier: process.env.STAGING_CASHIER_PASSWORD,
  [DOCTOR_USER]: process.env.STAGING_DOCTOR_PASSWORD,
};
const missing = Object.keys(PWD).filter((k) => !PWD[k]).map((k) => ENV_NAMES[k]);
const LOGIN_ONLY = process.argv.includes('--login-only');
if (missing.length && (LOGIN_ONLY || !process.argv.includes('--allow-missing'))) {
  console.error(`Parol berilmagan: ${missing.join(', ')}`);
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const log = (id, ok, detail, status) => {
  results.push({ id, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${id} | ${detail}${status !== undefined ? ` [${status}]` : ''}`);
};
const listOf = (b) => (Array.isArray(b) ? b : b?.items || b?.data || []);
const codeOf = (b) => b?.code;
const uuid = () => crypto.randomUUID();
const tzDate = (plusDays = 0) => new Date(Date.now() + 5 * 3600000 + plusDays * 86400000).toISOString().slice(0, 10);

async function api(method, path, token, body, headers = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(API + path, { method, headers: h, body: payload });
  const raw = await res.text();
  let b = null;
  try { b = raw ? JSON.parse(raw) : null; } catch { b = { raw }; }
  return { status: res.status, body: b, headers: res.headers };
}

// Login soni cheklangan (429): ketma-ket + Retry-After kutish (t45-api-check.mjs bilan bir xil)
async function login(username) {
  const password = PWD[username];
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await api('POST', '/auth/login', null, { username, password });
    if (res.status === 200) return res.body.accessToken;
    if (res.status !== 429) throw new Error(`login ${username}: ${res.status} ${JSON.stringify(res.body)}`);
    const retryAfter = Number(res.headers.get('retry-after'));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 35000;
    console.log(`login 429, ${Math.round(wait / 1000)} s kutamiz (urinish ${attempt})`);
    await sleep(wait);
  }
  throw new Error(`login ${username}: 429 takrorlanmoqda`);
}

const pay = (token, body, key) => api('POST', '/payments', token, body, key ? { 'Idempotency-Key': key } : {});

async function main() {
  const tokens = {};
  for (const u of ['admin', 'receptionist', 'cashier', DOCTOR_USER]) {
    if (!PWD[u]) { console.log(`SKIP | login ${u} | parol berilmagan`); continue; }
    tokens[u] = await login(u);
    await sleep(1500);
  }
  const { admin, receptionist: rec, cashier: cash, [DOCTOR_USER]: doc } = tokens;
  if (!admin || !cash || !rec || !doc) throw new Error('to‘rt rol tokeni kerak');
  const docId = (await api('GET', '/auth/me', doc)).body?.id;

  // --- 1. Rol matritsasi (TC-PAY-032, TC-PAY-028) ---
  log('PAY-032', (await api('GET', '/payments', null)).status === 401, 'tokensiz GET /payments → 401');
  for (const [u, t] of [['registrator', rec], ['shifokor', doc]]) {
    log('PAY-032', (await api('GET', '/payments', t)).status === 403, `${u} GET /payments → 403`);
    log('PAY-032', (await api('POST', '/payments', t, { visitId: 1, amount: 1000, method: 'CASH' }, { 'Idempotency-Key': uuid() })).status === 403, `${u} POST /payments → 403`);
    log('PAY-032', (await api('GET', '/payments/unpaid-visits', t)).status === 403, `${u} GET /payments/unpaid-visits → 403`);
  }
  for (const p of ['/reports/summary', '/reports/daily-revenue', '/reports/doctors', '/reports/debtors']) {
    log('PAY-028', (await api('GET', p, rec)).status === 403, `registrator ${p} → 403`);
    log('PAY-028', (await api('GET', p, doc)).status === 403, `shifokor ${p} → 403`);
    const c = (await api('GET', p, cash)).status;
    log('PAY-028', p === '/reports/debtors' ? c === 200 : c === 403, `kassir ${p} → ${p === '/reports/debtors' ? 200 : 403}`, c);
  }

  // --- 2. Ma'lumot tayyorlash: bemor, xizmat, qabul, tashrif ---
  const pRes = await api('POST', '/patients', rec, {
    firstName: 'TestT54', lastName: 'Tolov', phone: `+99893${String(Date.now()).slice(-7)}`, note: 'T-54 avtomatik test bemori',
  });
  if (![200, 201].includes(pRes.status)) throw new Error(`bemor yaratilmadi: ${pRes.status} ${JSON.stringify(pRes.body)}`);
  const patientId = pRes.body.id;
  const svcs = listOf((await api('GET', '/catalog/services?includeInactive=false', admin)).body);
  const svc = svcs.filter((s) => s.price >= 100000).sort((a, b) => a.price - b.price)[0] || svcs[0];
  if (!svc) throw new Error('preyskurantda xizmat yo‘q');
  console.log(`patient=${patientId} doctor=${docId} service="${svc.name}" price=${svc.price}`);

  // free-slots endpointi backendda hali yo'q (api.md: ixtiyoriy), shuning uchun bo'sh vaqtni
  // GET /doctors/:id/schedule (ish jadvali) bo'yicha o'zimiz topamiz: ish kuni, 09:00 dan boshlab 30 daqiqalik slotlar
  const week = listOf((await api('GET', `/doctors/${docId}/schedule`, admin)).body);
  const schedule = Object.fromEntries(week.map((d) => [d.weekday, d]));
  console.log(`doctor ${docId} schedule: ${week.map((d) => `${d.weekday}:${d.isWorking ? `${d.startTime}-${d.endTime}` : 'off'}`).join(' ')}`);

  async function newVisit(complete) {
    let appt = null;
    let lastErr = null;
    for (let d = 0; d < 10 && !appt; d++) {
      const date = tzDate(d);
      const weekday = new Date(`${date}T12:00:00+05:00`).getUTCDay() || 7; // 1 = Dushanba ... 7 = Yakshanba
      const day = schedule[weekday];
      if (!day?.isWorking) continue;
      const [sh, sm] = day.startTime.split(':').map(Number);
      const [eh, em] = day.endTime.split(':').map(Number);
      for (let m = sh * 60 + sm; m + 30 <= eh * 60 + em && !appt; m += 30) {
        const hh = String(Math.floor(m / 60)).padStart(2, '0');
        const mm = String(m % 60).padStart(2, '0');
        const startAt = new Date(`${date}T${hh}:${mm}:00+05:00`);
        if (startAt.getTime() < Date.now() + 5 * 60000) continue; // o'tib ketgan vaqtni tashlaymiz
        const endAt = new Date(startAt.getTime() + 30 * 60000);
        const res = await api('POST', '/appointments', rec, {
          patientId, doctorId: docId, startAt: startAt.toISOString(), endAt: endAt.toISOString(), note: 'T-54 avtomatik test',
        });
        if ([200, 201].includes(res.status)) { appt = res.body; break; }
        lastErr = `${res.status} ${JSON.stringify(res.body)}`;
        if (res.status !== 409) break; // bandlikdan boshqa xato — boshqa slotlarni sinamaymiz
      }
    }
    if (!appt) throw new Error(`10 kun ichida bo‘sh vaqt topilmadi: ${lastErr}`);
    const appointmentId = appt.id;
    let v = await api('POST', '/visits', doc, { appointmentId });
    if (![200, 201].includes(v.status)) {
      await api('POST', `/appointments/${appointmentId}/status`, rec, { status: 'ARRIVED' });
      v = await api('POST', '/visits', doc, { appointmentId });
    }
    if (![200, 201].includes(v.status)) throw new Error(`tashrif ochilmadi: ${v.status} ${JSON.stringify(v.body)}`);
    const add = await api('POST', `/visits/${v.body.id}/services`, doc, { serviceId: svc.id, quantity: 1 });
    if (![200, 201].includes(add.status)) throw new Error(`xizmat qo‘shilmadi: ${add.status} ${JSON.stringify(add.body)}`);
    if (complete) {
      // yakunlash uchun tashxis majburiy (422 DIAGNOSIS_REQUIRED)
      const dx = await api('PATCH', `/visits/${v.body.id}`, doc, { diagnosis: 'T-54 test tashxisi' });
      if (dx.status !== 200) throw new Error(`tashxis kiritilmadi: ${dx.status} ${JSON.stringify(dx.body)}`);
      const c = await api('POST', `/visits/${v.body.id}/complete`, doc);
      if (![200, 201].includes(c.status)) throw new Error(`tashrif yakunlanmadi: ${c.status} ${JSON.stringify(c.body)}`);
    }
    return v.body.id;
  }

  const visitId = await newVisit(true);
  const bill0 = (await api('GET', `/visits/${visitId}/bill`, cash)).body;
  const S = bill0.subtotal;
  log('PAY-001', S === svc.price && bill0.total === S, `yakunlangan tashrif hisobi: subtotal=${S}, total=${bill0.total}, debt=${bill0.debt}`);

  // --- 3. Chegirma (TC-PAY-011..016) ---
  const d10 = Math.floor(S * 0.1);
  log('PAY-014', (await api('POST', `/visits/${visitId}/discount`, cash, { amount: d10, reason: '' })).status === 400, 'kassir bo‘sh sabab bilan chegirma → 400');
  const ws = await api('POST', `/visits/${visitId}/discount`, cash, { amount: 0, reason: '   ' });
  if (ws.status !== 400) console.log(`TOPILMA | PAY-014 | faqat bo‘sh joylardan iborat sabab qabul qilindi → ${ws.status} (400 kutilgan). Backend: DiscountDto reason @MinLength(3), trim tekshiruvi yo‘q`);
  const d12 = await api('POST', `/visits/${visitId}/discount`, cash, { amount: d10 + 1, reason: 'T-54 test' });
  log('PAY-012', d12.status === 422 && codeOf(d12.body) === 'DISCOUNT_NOT_ALLOWED', `kassir 10%dan katta (${d10 + 1}) → 422 DISCOUNT_NOT_ALLOWED`, d12.status);
  // POST /discount → 201 (controller @Post, javob VisitBill)
  const d11 = await api('POST', `/visits/${visitId}/discount`, cash, { amount: d10, reason: 'T-54 test 10%' });
  log('PAY-011', [200, 201].includes(d11.status) && d11.body.total === S - d10, `kassir ${d10} chegirma → total=${d11.body?.total}`, d11.status);
  const d13 = await api('POST', `/visits/${visitId}/discount`, admin, { amount: d10 * 2, reason: 'T-54 admin chegirma' });
  log('PAY-013', [200, 201].includes(d13.status) && d13.body.total === S - d10 * 2, `admin ${d10 * 2} chegirma → total=${d13.body?.total}`, d13.status);
  const d16 = await api('POST', `/visits/${visitId}/discount`, admin, { amount: S + 1, reason: 'T-54 test ortiq' });
  log('PAY-016', [400, 422].includes(d16.status), 'chegirma subtotaldan katta → 400/422, total manfiy emas', d16.status);
  const back = await api('POST', `/visits/${visitId}/discount`, admin, { amount: d10, reason: 'T-54 10% ga qaytarish' });
  if (![200, 201].includes(back.status)) throw new Error(`chegirmani qaytarib bo‘lmadi: ${back.status}`);
  const T = S - d10; // yakuniy total: subtotal - 10%
  const debtOf = async () => (await api('GET', `/visits/${visitId}/bill`, cash)).body?.debt;

  // --- 4. To'lovlar (TC-PAY-004..007, 022, 023) ---
  log('PAY-006', (await pay(cash, { visitId, amount: 1000, method: 'CASH' })).status === 400, 'Idempotency-Key sarlavhasiz to‘lov → 400');
  log('PAY-005', (await pay(cash, { visitId, amount: 0, method: 'CASH' }, uuid())).status === 400, 'amount=0 → 400');
  log('PAY-005', (await pay(cash, { visitId, amount: -1000, method: 'CASH' }, uuid())).status === 400, 'amount=-1000 → 400');
  const over = await pay(cash, { visitId, amount: T + 1, method: 'CASH' }, uuid());
  log('PAY-004', over.status === 422 && codeOf(over.body) === 'PAYMENT_EXCEEDS_DEBT', `qarzdan katta (${T + 1}) → 422 PAYMENT_EXCEEDS_DEBT`, over.status);

  const p1 = Math.floor(T / 4);
  const key1 = uuid();
  const pay1 = await pay(cash, { visitId, amount: p1, method: 'CASH', note: 'T-54 qisman' }, key1);
  const pay1dup = await pay(cash, { visitId, amount: p1, method: 'CASH', note: 'T-54 qisman' }, key1);
  log('PAY-002', pay1.status === 201 && pay1.body.type === 'PAYMENT' && (await debtOf()) === T - p1, `qisman to‘lov ${p1} → qarz ${T - p1}`, pay1.status);
  log('PAY-007', pay1dup.status === 200 && pay1dup.body.id === pay1.body.id && (await debtOf()) === T - p1, 'bir xil kalit ikkinchi marta → 200, avvalgi to‘lov, qarz o‘zgarmadi', pay1dup.status);
  const conflict = await pay(cash, { visitId, amount: p1 + 1, method: 'CASH' }, key1);
  log('PAY-007', conflict.status === 409, 'o‘sha kalit boshqa summa bilan → 409 CONFLICT', conflict.status);

  const p2 = Math.floor(T / 4);
  const pay2 = await pay(cash, { visitId, amount: p2, method: 'CARD' }, uuid());
  log('PAY-003', pay2.status === 201 && (await debtOf()) === T - p1 - p2, `ikkinchi to‘lov (CARD) ${p2} → qarz ${T - p1 - p2}`, pay2.status);
  log('PAY-015', (await api('POST', `/visits/${visitId}/discount`, admin, { amount: 0, reason: 'T-54 test' })).status === 422, 'to‘lovdan keyin chegirma → 422');

  // --- 5. Chek, qaytarish (TC-PAY-017..022) ---
  const rc = await api('GET', `/payments/${pay1.body.id}/receipt`, cash);
  const r = rc.body || {};
  log('PAY-022', rc.status === 200 && /^\d{6}$/.test(r.receiptNo) && !!r.clinicName && !!r.clinicPhone && r.paidNow === p1 && r.method === 'CASH', `chek: receiptNo=${r.receiptNo}, klinika="${r.clinicName}", paidNow=${r.paidNow}`, rc.status);
  log('PAY-018', (await api('POST', `/payments/${pay1.body.id}/refund`, cash, { amount: 1000, reason: 'T-54' })).status === 403, 'kassir qaytarish → 403');
  log('PAY-020', (await api('POST', `/payments/${pay1.body.id}/refund`, admin, { amount: 1000, reason: '' })).status === 400, 'admin sababsiz qaytarish → 400');
  const rAmt = Math.floor(p1 / 2);
  const ref = await api('POST', `/payments/${pay1.body.id}/refund`, admin, { amount: rAmt, reason: 'T-54 qisman qaytarish' });
  log('PAY-017', [200, 201].includes(ref.status) && ref.body.type === 'REFUND' && (await debtOf()) === T - p1 - p2 + rAmt, `qaytarish ${rAmt} → qarz ${T - p1 - p2 + rAmt}`, ref.status);
  const refOver = await api('POST', `/payments/${pay1.body.id}/refund`, admin, { amount: p1 - rAmt + 1, reason: 'T-54 ortiq' });
  log('PAY-019', [400, 422].includes(refOver.status), 'asl to‘lovdan ortiq qaytarish → 400/422', refOver.status);
  log('PAY-021', [404, 405].includes((await api('PATCH', `/payments/${pay1.body.id}`, admin, { amount: 1 })).status), 'PATCH /payments/:id → 404/405');
  log('PAY-021', [404, 405].includes((await api('DELETE', `/payments/${pay1.body.id}`, admin)).status), 'DELETE /payments/:id → 404/405');

  // Qolgan qarzni to'lab, kassa navbatidan chiqaramiz
  const rest = await debtOf();
  const last = await pay(cash, { visitId, amount: rest, method: 'TRANSFER' }, uuid());
  const billEnd = (await api('GET', `/visits/${visitId}/bill`, cash)).body;
  log('PAY-001', last.status === 201 && billEnd.debt === 0, `qolgan ${rest} (TRANSFER) → qarz ${billEnd.debt}`, last.status);
  log('PAY-033', rest > 0 && last.status === 201 && last.body.type === 'PAYMENT' && billEnd.debt === 0, `qaytarishdan keyin qaytgan qarz ${rest} to‘landi → qarz ${billEnd.debt}`, last.status);
  const queue = listOf((await api('GET', '/payments/unpaid-visits?page=1&pageSize=100', cash)).body);
  log('PAY-001', !queue.some((v) => v.visitId === visitId), 'to‘liq to‘langan tashrif kassa navbatida yo‘q');
  const leak = /diagnosis|complaint|anamnesis/i.test(JSON.stringify(billEnd));
  log('PAY-031', !leak, 'bill javobida tibbiy maydonlar (tashxis/shikoyat) yo‘q');

  // --- 6. OPEN tashrifga to'lov (TC-PAY-010) ---
  const openVisit = await newVisit(false);
  const openPay = await pay(cash, { visitId: openVisit, amount: 1000, method: 'CASH' }, uuid());
  log('PAY-010', [409, 422].includes(openPay.status), 'OPEN tashrifga to‘lov → 409/422', openPay.status);
  await api('POST', `/visits/${openVisit}/complete`, doc); // sinov tashrifini yopamiz

  // --- 7. Jurnal va hisobotlar (TC-PAY-023..029) ---
  const day = tzDate(0);
  const fromIso = `${day}T00:00:00+05:00`;
  const toIso = new Date(new Date(fromIso).getTime() + 86400000 - 1).toISOString();
  const jr = await api('GET', `/payments?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}&page=1&pageSize=100`, cash);
  const items = listOf(jr.body);
  const tt = jr.body?.totals;
  log('PAY-023', jr.status === 200 && items.some((p) => p.id === pay1.body.id) && items.every((p) => new Date(p.createdAt) >= new Date(fromIso) && new Date(p.createdAt) <= new Date(toIso)), `kassa jurnali: ${items.length} yozuv, bizning to‘lov bor`, jr.status);
  log('PAY-023', !!tt && tt.net === tt.cash + tt.card + tt.transfer - tt.refunds, `totals.net=${tt?.net} = cash+card+transfer-refunds`, jr.status);
  const cashOnly = listOf((await api('GET', `/payments?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}&method=CASH&page=1&pageSize=100`, cash)).body);
  log('PAY-023', cashOnly.every((p) => p.method === 'CASH'), 'method=CASH filtri faqat CASH qaytaradi');
  const prevDay = tzDate(-1);
  const prevJ = listOf((await api('GET', `/payments?from=${encodeURIComponent(`${prevDay}T00:00:00+05:00`)}&to=${encodeURIComponent(new Date(new Date(`${prevDay}T00:00:00+05:00`).getTime() + 86400000 - 1).toISOString())}&page=1&pageSize=100`, cash)).body);
  log('PAY-024', !prevJ.some((p) => p.id === pay1.body.id), 'bugungi to‘lov Toshkent bo‘yicha kechagi kunga kirmaydi (19:00Z chegarasi)');

  const sum = await api('GET', `/reports/summary?date=${day}`, admin);
  log('PAY-024', sum.status === 200 && typeof sum.body?.revenue?.net === 'number' && sum.body.date === day, `summary ${day}: net=${sum.body?.revenue?.net}, totalDebt=${sum.body?.totalDebt}`, sum.status);
  const dr = await api('GET', `/reports/daily-revenue?from=${tzDate(-2)}&to=${day}`, admin);
  const drList = listOf(dr.body);
  log('PAY-025', dr.status === 200 && drList.length === 3 && drList.every((d) => d.net === d.cash + d.card + d.transfer - d.refunds), `daily-revenue 3 kun (to‘lovsiz kun 0 bilan): ${drList.map((d) => `${d.date}=${d.net}`).join(', ')}`, dr.status);
  // api.md 4.12: format=xlsx (csv yo'q) — Excel fayl
  const xls = await fetch(`${API}/reports/daily-revenue?from=${tzDate(-2)}&to=${day}&format=xlsx`, { headers: { authorization: `Bearer ${admin}` } });
  const xlsBuf = Buffer.from(await xls.arrayBuffer());
  const isZip = xlsBuf.length > 1000 && xlsBuf[0] === 0x50 && xlsBuf[1] === 0x4b; // xlsx — bu ZIP (PK)
  log('PAY-025', xls.status === 200 && /spreadsheetml/.test(xls.headers.get('content-type') || '') && isZip && /filename=/.test(xls.headers.get('content-disposition') || ''), `xlsx yuklanadi (${xlsBuf.length} bayt, ${xls.headers.get('content-type')}, ${xls.headers.get('content-disposition')})`, xls.status);
  const dr2 = await api('GET', `/reports/doctors?from=${tzDate(-2)}&to=${day}`, admin);
  log('PAY-026', dr2.status === 200 && Array.isArray(dr2.body) && dr2.body.every((x) => typeof x.billedShare === 'number' && typeof x.collectedShare === 'number'), `shifokorlar hisoboti: ${listOf(dr2.body).length} shifokor`, dr2.status);
  const db = await api('GET', '/reports/debtors?page=1&pageSize=20', admin);
  const dbList = listOf(db.body);
  const sorted = dbList.every((x, i) => i === 0 || dbList[i - 1].debt >= x.debt);
  log('PAY-027', db.status === 200 && sorted, `qarzdorlar: ${dbList.length} yozuv, kamayish tartibida`, db.status);
  const dbMin = listOf((await api('GET', '/reports/debtors?minDebt=1000000&page=1&pageSize=20', cash)).body);
  log('PAY-027', dbMin.every((x) => x.debt >= 1000000), 'minDebt=1000000 filtri qo‘llanadi');
  log('PAY-029', !dbList.some((x) => (x.patient?.id ?? x.patientId) === patientId && x.debt !== 0), 'to‘liq to‘langan test bemori qarzdorlar ro‘yxatida qarzi bilan yo‘q');

  console.log('\nQo‘lda (browser/soat): TC-PAY-008 (ikki marta bosish), TC-PAY-009 (ikki kassir), TC-PAY-024 (aynan 23:50/00:10), TC-PAY-030 (audit jurnal) — t54-regress-reja.md bo‘yicha.');
  const failed = results.filter((r) => !r.ok);
  console.log(`\nJami: ${results.length} tekshiruv, PASS ${results.length - failed.length}, FAIL ${failed.length}`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error('XATO:', e.message); process.exit(1); });
