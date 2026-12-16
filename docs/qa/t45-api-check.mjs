// T-45 staging API tekshiruvi: tibbiy karta (tish formulasi, tashrif, reja, fayl, rollar)
// Ishlatish (PowerShell):
//   $env:STAGING_ADMIN_PASSWORD='...'; $env:STAGING_RECEPTIONIST_PASSWORD='...'
//   $env:STAGING_CASHIER_PASSWORD='...'; $env:STAGING_DOCTOR_PASSWORD='...'
//   node docs/qa/t45-api-check.mjs
// Parollar hech qachon faylga yozilmaydi: faqat env o'zgaruvchilardan o'qiladi.
const BASE = process.env.STAGING_URL || 'https://dental.84-46-252-77.sslip.io';
const API = `${BASE}/api`;
const DOCTOR_USER = process.env.STAGING_DOCTOR_USERNAME || 'dr_jasur';
const PWD = {
  admin: process.env.STAGING_ADMIN_PASSWORD,
  receptionist: process.env.STAGING_RECEPTIONIST_PASSWORD,
  cashier: process.env.STAGING_CASHIER_PASSWORD,
  [DOCTOR_USER]: process.env.STAGING_DOCTOR_PASSWORD,
};
const ENV_NAMES = {
  admin: 'STAGING_ADMIN_PASSWORD',
  receptionist: 'STAGING_RECEPTIONIST_PASSWORD',
  cashier: 'STAGING_CASHIER_PASSWORD',
  [DOCTOR_USER]: 'STAGING_DOCTOR_PASSWORD',
};
const missing = Object.keys(PWD).filter((k) => !PWD[k]).map((k) => ENV_NAMES[k]);
if (missing.length) {
  console.error('Parol berilmagan: ' + missing.join(', '));
  process.exit(1);
}

const results = [];
const log = (id, ok, text, extra) => {
  results.push({ id, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${id} | ${text}${extra !== undefined ? ' | ' + JSON.stringify(extra) : ''}`);
};

async function api(method, path, token, body, headers = {}) {
  const isForm = body instanceof FormData;
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(isForm ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  const raw = await res.text();
  let json = null;
  try { json = raw ? JSON.parse(raw) : null; } catch { json = { raw }; }
  return { status: res.status, body: json };
}

// Login sekundiga 5 ta so'rov bilan cheklangan (429), shuning uchun kutib qayta urinamiz
const login = async (username) => {
  for (let attempt = 1; attempt <= 6; attempt++) {
    const r = await api('POST', '/auth/login', null, { username, password: PWD[username] });
    if (r.status === 200) return r.body.accessToken;
    if (r.status !== 429) throw new Error(`login ${username}: ${r.status} ${JSON.stringify(r.body)}`);
    console.log(`login 429, 20 s kutamiz (urinish ${attempt})`);
    await new Promise((res) => setTimeout(res, 20000));
  }
  throw new Error(`login ${username}: 429 takrorlanmoqda`);
};

const listOf = (b) => (Array.isArray(b) ? b : b?.items || b?.data || []);
const codeOf = (b) => b?.code;

async function main() {
  const [admin, rec, cash, doc] = await Promise.all(
    ['admin', 'receptionist', 'cashier', DOCTOR_USER].map((u) => login(u)),
  );
  const docId = (await api('GET', '/auth/me', doc)).body?.id;

  // --- ma'lumot tayyorlash: bemorlar ---
  const somePatients = listOf((await api('GET', '/patients?page=1&pageSize=2', admin)).body);
  let patientId = somePatients[0]?.id;
  if (!patientId) {
    const p = await api('POST', '/patients', rec, {
      firstName: 'TestT45', lastName: 'TibbiyKarta', phone: `+99890${String(Date.now()).slice(-7)}`,
      note: 'T-45 avtomatik test bemori',
    });
    if (![200, 201].includes(p.status)) throw new Error(`bemor yaratilmadi: ${p.status} ${JSON.stringify(p.body)}`);
    patientId = p.body.id;
  }
  // Shifokorga tegishli bemor (o'tgan 31 kundagi qabul yoki tashrifdan topiladi)
  const from = new Date(Date.now() - 31 * 86400000).toISOString();
  const to = new Date(Date.now() + 86400000).toISOString();
  const docAppts = listOf((await api('GET', `/appointments?from=${from}&to=${to}`, doc)).body);
  const docPatientId = docAppts[0]?.patientId ?? docAppts[0]?.patient?.id;
  console.log(`patient=${patientId} doctorPatient=${docPatientId ?? 'yo‘q'} doctor=${DOCTOR_USER}`);

  // --- Tish formulasi (TC-MED-001..005) ---
  log('MED-001', (await api('GET', `/patients/${patientId}/teeth`, null)).status === 401, 'tokensiz /teeth → 401');
  log('MED-001', (await api('GET', `/patients/${patientId}/teeth`, rec)).status === 403, 'registrator /teeth → 403');
  log('MED-001', (await api('GET', `/patients/${patientId}/teeth`, cash)).status === 403, 'kassir /teeth → 403');
  const teeth = await api('GET', `/patients/${patientId}/teeth`, admin);
  log('MED-002', teeth.status === 200 && Array.isArray(teeth.body), 'admin /teeth → 200 To’plam', teeth.status);
  const hist41 = await api('GET', `/patients/${patientId}/teeth/41/history`, admin);
  log('MED-003', hist41.status === 200 && Array.isArray(hist41.body), '41-tish tarixi → 200', hist41.status);
  const hist19 = await api('GET', `/patients/${patientId}/teeth/19/history`, admin);
  log('MED-004', hist19.status === 400 && codeOf(hist19.body) === 'VALIDATION_ERROR', '19-tish tarixi → 400 VALIDATION_ERROR', hist19.status);
  const adminPostTooth = await api('POST', `/patients/${patientId}/teeth`, admin, { toothNumber: 41, status: 'CARIES', visitId: 1 });
  log('MED-005', adminPostTooth.status === 403, 'admin tish yozmaydi → 403', adminPostTooth.status);
  if (docPatientId) {
    const badTooth = await api('POST', `/patients/${docPatientId}/teeth`, doc, { toothNumber: 19, status: 'CARIES', visitId: 1 });
    log('MED-005', badTooth.status === 400 && codeOf(badTooth.body) === 'VALIDATION_ERROR', 'shifokor 19-tish yozadi → 400', badTooth.status);
  } else {
    log('MED-005', false, 'SKIP: shifokorning bemori topilmadi (o‘tgan 31 kunda qabul yo‘q)');
  }

  // --- Tashriflar va rollar (TC-MED-006..010) ---
  log('MED-006', (await api('GET', `/patients/${patientId}/visits`, null)).status === 401, 'tokensiz /visits → 401');
  log('MED-006', (await api('GET', `/patients/${patientId}/visits`, rec)).status === 403, 'registrator bemor tashriflarini ko‘rmaydi → 403');
  log('MED-006', (await api('GET', `/patients/${patientId}/visits`, cash)).status === 403, 'kassir bemor tashriflarini ko‘rmaydi → 403');
  const adminVisits = await api('GET', `/patients/${patientId}/visits`, admin);
  log('MED-007', adminVisits.status === 200 && Array.isArray(adminVisits.body), 'admin /patients/:id/visits → 200', adminVisits.status);
  const visit1 = adminVisits.body?.[0];
  if (visit1) {
    log('MED-008', (await api('GET', `/visits/${visit1.id}`, rec)).status === 403, 'registrator /visits/:id → 403');
    const otherVisit = adminVisits.body.find((v) => v.doctorId !== docId);
    if (otherVisit) {
      log('MED-009', (await api('GET', `/visits/${otherVisit.id}`, doc)).status === 403, 'shifokor o‘zga tashrifni ko‘rmaydi → 403');
    } else if (visit1.doctorId === docId) {
      log('MED-009', (await api('GET', `/visits/${visit1.id}`, doc)).status === 200, 'shifokor o‘z tashrifini ko‘radi → 200');
    } else {
      log('MED-009', false, 'SKIP: boshqa shifokor tashrifi topilmadi');
    }
    const bill = await api('GET', `/visits/${visit1.id}/bill`, cash);
    const billText = JSON.stringify(bill.body || {});
    const leak = /diagnosis|complaint/.test(billText);
    log('MED-010', [200, 403, 404].includes(bill.status) && !leak, 'kassir hisobi tibbiy maydonlarni (tashxis/shikoyat) ko‘rsatmaydi', bill.status);
    log('MED-010', (await api('GET', `/visits/${visit1.id}`, cash)).status === 403, 'kassir /visits/:id → 403');
  } else {
    log('MED-008', false, 'SKIP: bemorda tashrif yo‘q — brauzerda shifokor tashrifini yaratib qayta ishga tushiring');
  }

  // --- Davolash rejasi (TC-MED-011..014) ---
  log('MED-011', (await api('GET', `/patients/${patientId}/treatment-plans`, rec)).status === 403, 'registrator rejani ko‘rmaydi → 403');
  log('MED-011', (await api('GET', `/patients/${patientId}/treatment-plans`, cash)).status === 403, 'kassir rejani ko‘rmaydi → 403');
  const plans = await api('GET', `/patients/${patientId}/treatment-plans`, admin);
  log('MED-012', plans.status === 200 && Array.isArray(plans.body), 'admin rejani ko‘radi → 200', plans.status);
  const adminPlan = await api('POST', `/patients/${patientId}/treatment-plans`, admin, { title: 'T-45 test', items: [] });
  log('MED-013', adminPlan.status === 403, 'admin reja tuzmaydi → 403', adminPlan.status);
  const ghostPlan = await api('GET', '/treatment-plans/999999999', admin);
  log('MED-014', ghostPlan.status === 404, 'yo‘q reja → 404', ghostPlan.status);

  // --- Fayllar (TC-MED-015..019) ---
  log('MED-015', (await api('GET', '/files/1/content', null)).status === 401, 'tokensiz fayl → 401');
  log('MED-015', (await api('GET', `/patients/${patientId}/files`, rec)).status === 403, 'registrator fayllarni ko‘rmaydi → 403');
  log('MED-015', (await api('GET', `/patients/${patientId}/files`, cash)).status === 403, 'kassir fayllarni ko‘rmaydi → 403');
  const fileList = await api('GET', `/patients/${patientId}/files`, admin);
  log('MED-016', fileList.status === 200 && Array.isArray(fileList.body), 'admin fayllar ro‘yxati → 200', fileList.status);
  if (docPatientId) {
    const exe = new FormData();
    exe.append('kind', 'DOCUMENT');
    exe.append('file', new Blob([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00])]), 'virus.exe');
    const bad = await api('POST', `/patients/${docPatientId}/files`, doc, exe);
    log('MED-017', bad.status === 415 && codeOf(bad.body) === 'FILE_TYPE_NOT_ALLOWED', 'exe fayl → 415 FILE_TYPE_NOT_ALLOWED', bad.status);
    const big = new Uint8Array(16 * 1024 * 1024);
    big.set([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]); // %PDF-1.4
    const bigForm = new FormData();
    bigForm.append('kind', 'DOCUMENT');
    bigForm.append('file', new Blob([big], { type: 'application/pdf' }), 'katta.pdf');
    const bigRes = await api('POST', `/patients/${docPatientId}/files`, doc, bigForm);
    log('MED-018', bigRes.status === 413 && codeOf(bigRes.body) === 'FILE_TOO_LARGE', '16 MB fayl → 413 FILE_TOO_LARGE', bigRes.status);
    const foreign = new FormData();
    foreign.append('kind', 'PHOTO');
    foreign.append('file', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' }), 'a.png');
    const foreignRes = await api('POST', `/patients/${patientId}/files`, doc, foreign);
    log('MED-019', foreignRes.status === 403, 'shifokor o‘zga bemorga fayl yuklaydi → 403', foreignRes.status);
  } else {
    log('MED-017', false, 'SKIP: shifokorning bemori topilmadi');
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nJami: ${results.length} tekshiruv, PASS ${results.length - failed.length}, FAIL ${failed.length}`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error('XATO:', e.message); process.exit(1); });
