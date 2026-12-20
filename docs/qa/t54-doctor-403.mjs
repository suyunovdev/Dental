// T-54 qo'shimcha tekshiruv: 2-shifokor (dr_nodira) boshqa shifokorning tashrifiga kira olmaydi
// (TC-MED-018 + TC-PAY-032 kengaytmasi). Hech narsa yaratmaydi — faqat o'qiydi va 403 kutadi.
//
// Ishlatish (PowerShell):
//   $env:STAGING_DOCTOR_PASSWORD='<dr_jasur paroli>'; $env:STAGING_DOCTOR2_PASSWORD='<dr_nodira paroli>'
//   node docs/qa/t54-doctor-403.mjs

const BASE = process.env.STAGING_URL || 'https://dental.84-46-252-77.sslip.io';
const API = `${BASE}/api`;
const DOC1 = process.env.STAGING_DOCTOR_USERNAME || 'dr_jasur';
const DOC2 = process.env.STAGING_DOCTOR2_USERNAME || 'dr_nodira';
const PWD = { [DOC1]: process.env.STAGING_DOCTOR_PASSWORD, [DOC2]: process.env.STAGING_DOCTOR2_PASSWORD };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const log = (id, ok, detail, status) => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${id} | ${detail}${status !== undefined ? ` [${status}]` : ''}`);
};
const tzDate = (plusDays = 0) => new Date(Date.now() + 5 * 3600000 + plusDays * 86400000).toISOString().slice(0, 10);
const listOf = (b) => (Array.isArray(b) ? b : b?.items || b?.data || []);

async function api(method, path, token, body) {
  const h = {};
  if (token) h.authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(API + path, { method, headers: h, body: payload });
  const raw = await res.text();
  let b = null;
  try { b = raw ? JSON.parse(raw) : null; } catch { b = { raw }; }
  return { status: res.status, body: b, headers: res.headers };
}

async function login(username) {
  if (!PWD[username]) { console.error(`Parol berilmagan: ${username}`); process.exit(2); }
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await api('POST', '/auth/login', null, { username, password: PWD[username] });
    if (res.status === 200) return res.body.accessToken;
    if (res.status !== 429) throw new Error(`login ${username}: ${res.status} ${JSON.stringify(res.body)}`);
    const ra = Number(res.headers.get('retry-after'));
    const wait = Number.isFinite(ra) && ra > 0 ? ra * 1000 : 35000;
    console.log(`login 429, ${Math.round(wait / 1000)} s kutamiz (urinish ${attempt})`);
    await sleep(wait);
  }
  throw new Error(`login ${username}: 429 takrorlanmoqda`);
}

async function main() {
  const t1 = await login(DOC1);
  await sleep(1500);
  const t2 = await login(DOC2);
  const me1 = (await api('GET', '/auth/me', t1)).body;
  const me2 = (await api('GET', '/auth/me', t2)).body;
  console.log(`1-shifokor: ${DOC1} (id=${me1?.id}), 2-shifokor: ${DOC2} (id=${me2?.id})`);

  // 1-shifokorning tashrifi bor qabulini topamiz (oxirgi 1 kundan keyingi 14 kungacha)
  const from = `${tzDate(-1)}T00:00:00+05:00`;
  const to = new Date(new Date(`${tzDate(14)}T00:00:00+05:00`).getTime() + 86400000 - 1).toISOString();
  const appts1 = listOf((await api('GET', `/appointments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, t1)).body);
  const withVisit = appts1.filter((a) => a.visitId);
  if (!withVisit.length) throw new Error(`${DOC1} uchun tashrifi bor qabul topilmadi (avval t54-api-check.mjs ishga tushiring)`);
  const a1 = withVisit[0];
  const visitId = a1.visitId;
  const patientId = a1.patient?.id ?? a1.patientId;
  console.log(`namuna: appointment=${a1.id}, visit=${visitId}, patient=${patientId} (${DOC1} bemori)`);

  // --- 2-shifokor boshqa shifokorning tashrifiga urinadi ---
  const g = await api('GET', `/visits/${visitId}`, t2);
  log('TC-MED-018', g.status === 403, `${DOC2} GET /visits/${visitId} (begona tashrif) → 403`, g.status);
  const p = await api('PATCH', `/visits/${visitId}`, t2, { note: 'T-54 ruxsatsiz urinish' });
  log('TC-MED-018', p.status === 403, `${DOC2} PATCH /visits/${visitId} → 403`, p.status);
  const c = await api('POST', `/visits/${visitId}/complete`, t2);
  log('TC-MED-018', c.status === 403, `${DOC2} POST /visits/${visitId}/complete → 403`, c.status);
  const b = await api('GET', `/visits/${visitId}/bill`, t2);
  log('TC-MED-019', b.status === 403, `${DOC2} GET /visits/${visitId}/bill (kassa hisobi) → 403`, b.status);
  const teeth = await api('GET', `/patients/${patientId}/teeth`, t2);
  log('TC-MED-014', teeth.status === 403, `${DOC2} GET /patients/${patientId}/teeth (begona bemor) → 403`, teeth.status);

  // --- Nazorat: 2-shifokor ro'yxatida 1-shifokor qabuli ko'rinmaydi ---
  const appts2 = listOf((await api('GET', `/appointments?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, t2)).body);
  log('TC-MED-018', !appts2.some((a) => a.id === a1.id), `${DOC2} qabullar ro'yxatida ${DOC1} qabuli yo'q (${appts2.length} ta o'ziniki)`);

  const failed = results.filter((r) => !r).length;
  console.log(`\nJami: ${results.length} tekshiruv, PASS ${results.length - failed}, FAIL ${failed}`);
  if (failed) process.exit(1);
}

main().catch((e) => { console.error('XATO:', e.message); process.exit(1); });
