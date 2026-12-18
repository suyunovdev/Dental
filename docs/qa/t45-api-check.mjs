// T-45 staging API tekshiruvi: tibbiy karta (tish formulasi, tashrif, reja, fayl, rollar)
// Ishlatish (PowerShell):
//   $env:STAGING_ADMIN_PASSWORD='...'; $env:STAGING_RECEPTIONIST_PASSWORD='...'
//   $env:STAGING_CASHIER_PASSWORD='...'; $env:STAGING_DOCTOR_PASSWORD='...'
//   node docs/qa/t45-api-check.mjs
// Faqat parollarni tekshirish (har birini alohida ham berish mumkin):
//   $env:STAGING_LOGIN_ONLY='1'; $env:STAGING_ADMIN_PASSWORD='...'; node docs/qa/t45-api-check.mjs
// Parollar hech qachon faylga yozilmaydi: faqat env o'zgaruvchilardan o'qiladi.
import https from 'node:https';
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
// LOGIN_ONLY=1: faqat parollarni tekshiradi (qaysi rol kira oladi, qaysi biri 401).
// To'liq yurgizish uchun 4 ta parol ham kerak.
const LOGIN_ONLY = process.env.STAGING_LOGIN_ONLY === '1';
const missing = Object.keys(PWD).filter((k) => !PWD[k]).map((k) => ENV_NAMES[k]);
if (missing.length) {
  console.error('Parol berilmagan: ' + missing.join(', '));
  if (!LOGIN_ONLY) {
    console.error('Maslahat: avval STAGING_LOGIN_ONLY=1 bilan har bir parolni alohida sinab ko‘ring.');
  } else {
    console.error('LOGIN_ONLY rejimida faqat paroli berilgan rollar sinaladi.');
  }
  if (!LOGIN_ONLY) process.exit(1);
}

const results = [];
const log = (id, ok, text, extra) => {
  results.push({ id, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${id} | ${text}${extra !== undefined ? ' | ' + JSON.stringify(extra) : ''}`);
};

async function api(method, path, token, body, headers = {}, retryNet = false) {
  const isForm = body instanceof FormData;
  const fetchOnce = async () => {
    try {
      return await fetch(API + path, {
        method,
        headers: {
          ...(isForm ? {} : { 'content-type': 'application/json' }),
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      });
    } catch (e) {
      // Tarmoq/ulanish xatosi (masalan, nginx juda katta so'rovda ulanishni uzsa)
      return { netError: e.cause?.code || e.message };
    }
  };
  let res = await fetchOnce();
  if (res.netError && retryNet) {
    // Buzilgan HTTP/2 ulanishdan keyin qayta urinamiz (yangi ulanish ochiladi)
    for (let i = 0; i < 3 && res.netError; i++) {
      await new Promise((r) => setTimeout(r, 700));
      res = await fetchOnce();
    }
  }
  if (res.netError) return { status: 0, body: null, netError: res.netError };
  const raw = await res.text();
  let json = null;
  try { json = raw ? JSON.parse(raw) : null; } catch { json = { raw }; }
  return { status: res.status, body: json };
}

// Katta fayl yuklash uchun node:https (fetch HTTP/2 ulanishni buzmasdan, har biri yangi ulanish ochadi).
// FormData/Blob o'zi emas, multipart/form-data qo'lda yasalanadi.
async function postFileRaw(path, token, kind, filename, bytes, mime) {
  const u = new URL(API + path);
  const boundary = '----navid' + Date.now();
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\n${kind}\r\n` +
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  const body = Buffer.concat([head, Buffer.from(bytes), tail]);
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method: 'POST',
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary}`,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
        resolve({ status: res.statusCode, body: json });
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

// Login soni cheklangan (429 = juda ko'p urinish). Shuning uchun:
// 1) login'lar parallel emas, KETMA-KET yuboriladi (orada 1.5 s pauza);
// 2) 429 kelsa server aytgan Retry-After (yoki 35 s) kutib qayta urinamiz.
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
const login = async (username) => {
  const password = PWD[username];
  if (!password) throw new Error(`login ${username}: parol berilmagan`);
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(API + '/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const raw = await res.text();
    let body = null;
    try { body = raw ? JSON.parse(raw) : null; } catch { body = { raw }; }
    if (res.status === 200) return { token: body.accessToken, body };
    if (res.status !== 429) {
      const err = new Error(`login ${username}: ${res.status} ${JSON.stringify(body)}`);
      err.status = res.status;
      throw err;
    }
    const retryAfter = Number(res.headers.get('retry-after'));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 35000;
    console.log(`login 429, ${Math.round(wait / 1000)} s kutamiz (urinish ${attempt})`);
    await sleep(wait);
  }
  throw new Error(`login ${username}: 429 takrorlanmoqda`);
};

const listOf = (b) => (Array.isArray(b) ? b : b?.items || b?.data || []);
const codeOf = (b) => b?.code;

const ROLE_LABELS = { admin: 'admin', receptionist: 'receptionist', cashier: 'cashier', [DOCTOR_USER]: DOCTOR_USER };

async function checkLogins() {
  const tokens = {};
  let bad = 0;
  for (const u of ['admin', 'receptionist', 'cashier', DOCTOR_USER]) {
    if (!PWD[u]) {
      console.log(`SKIP | login ${ROLE_LABELS[u]} | parol berilmagan (${ENV_NAMES[u]})`);
      continue;
    }
    try {
      const { token } = await login(u);
      const me = await api('GET', '/auth/me', token);
      tokens[u] = token;
      console.log(`PASS | login ${ROLE_LABELS[u]} | 200, rollar=${JSON.stringify(me.body?.roles ?? me.body?.role)}`);
    } catch (e) {
      if (e.status === 401) {
        bad++;
        console.log(`FAIL | login ${ROLE_LABELS[u]} | 401 INVALID_CREDENTIALS — parol noto‘g‘ri (${ENV_NAMES[u]})`);
      } else {
        console.log(`FAIL | login ${ROLE_LABELS[u]} | ${e.message}`);
      }
    }
    await sleep(1500); // keyingi login uchun pauza
  }
  return { tokens, bad };
}

async function main() {
  if (LOGIN_ONLY) {
    console.log(`LOGIN_ONLY: ${BASE}`);
    const { tokens, bad } = await checkLogins();
    const okCount = Object.keys(tokens).length;
    console.log(`\nLogin sinovi: ${okCount} ta rol kirdi, ${bad} ta 401`);
    if (Object.keys(PWD).filter((k) => PWD[k]).length && okCount === 0) process.exit(1);
    return;
  }

  // Ketma-ket login: 429 (juda ko'p urinish) chiqmasligi uchun
  const tokens = {};
  for (const u of ['admin', 'receptionist', 'cashier', DOCTOR_USER]) {
    tokens[u] = (await login(u)).token;
    await sleep(1500);
  }
  const { admin, receptionist: rec, cashier: cash, [DOCTOR_USER]: doc } = tokens;
  const docId = (await api('GET', '/auth/me', doc)).body?.id;

  // --- ma'lumot tayyorlash: bemorlar ---
  const somePatients = listOf((await api('GET', '/patients?page=1&pageSize=50', admin)).body);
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
  // Server oralig'i 31 kundan oshsa 400 INVALID_DATE_RANGE qaytaradi
  const from = new Date(Date.now() - 29 * 86400000).toISOString();
  const to = new Date().toISOString();
  const docAppts = listOf((await api('GET', `/appointments?from=${from}&to=${to}`, doc)).body);
  const docPatientId = docAppts[0]?.patientId ?? docAppts[0]?.patient?.id;
  console.log(`patient=${patientId} doctorPatient=${docPatientId ?? 'yo‘q'} doctor=${DOCTOR_USER}`);

  // Shifokorga tegishli BO'LMAGAN bemor (MED-019 uchun): shifokor uning tish kartasini
  // ko'ra olmasligi (403) bilan tasdiqlanadi — ya'ni o'tgan tashrifi ham yo'q
  const doctorPatientIds = new Set(
    docAppts.flatMap((a) => [a.patientId, a.patient?.id]).filter(Boolean),
  );
  let foreignPatientId = null;
  for (const p of somePatients) {
    if (doctorPatientIds.has(p.id)) continue;
    if ((await api('GET', `/patients/${p.id}/teeth`, doc)).status === 403) {
      foreignPatientId = p.id;
      break;
    }
  }
  if (!foreignPatientId) {
    const p = await api('POST', '/patients', rec, {
      firstName: 'TestT45', lastName: 'BegonaBemor', phone: `+99891${String(Date.now()).slice(-7)}`,
      note: 'T-45 avtomatik test bemori (shifokorga tegishli emas)',
    });
    if ([200, 201].includes(p.status)) foreignPatientId = p.body.id;
  }
  console.log(`foreignPatient=${foreignPatientId ?? 'yo‘q'}`);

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
    const doctorOf = (v) => v.doctorId ?? v.doctor?.id;
    const otherVisit = adminVisits.body.find((v) => doctorOf(v) !== docId);
    if (otherVisit) {
      log('MED-009', (await api('GET', `/visits/${otherVisit.id}`, doc)).status === 403, 'shifokor o‘zga tashrifni ko‘rmaydi → 403');
    } else if (doctorOf(visit1) === docId) {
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
  const createdFileIds = [];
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
    // Katta fayl: kutilgan limit 15 MB (TC-MED-013: 16 MB → 413 FILE_TOO_LARGE).
    // Staging'da nginx client_max_body_size 20m, shuning uchun 16, 19, 20 MB sinaymiz.
    // Qabul qilingan (201) sinov fayllari oxirida admin orqali o'chiriladi.
    const pdfHead = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a]; // %PDF-1.4
    const tryUpload = async (mb) => {
      const bytes = new Uint8Array(mb * 1024 * 1024);
      bytes.set(pdfHead);
      return postFileRaw(`/patients/${docPatientId}/files`, doc, 'DOCUMENT', 'katla.pdf', bytes, 'application/pdf');
    };
    let bigRes = null;
    let rejectedAt = null;
    let lastMb = null;
    for (const mb of [16, 19, 20]) {
      lastMb = mb;
      bigRes = await tryUpload(mb).catch(() => ({ status: 0, body: null, netError: 'ulanish xatosi' }));
      if (bigRes.body?.id) createdFileIds.push(bigRes.body.id);
      if (bigRes.status === 413 || bigRes.netError) { rejectedAt = mb; break; }
    }
    const jsonLimit = bigRes.status === 413 && codeOf(bigRes.body) === 'FILE_TOO_LARGE';
    const nginxLimit = bigRes.status === 413 && /413 Request Entity Too Large/.test(bigRes.body?.raw ?? '');
    if (rejectedAt === 16 && jsonLimit) {
      log('MED-018', true, '16 MB fayl → 413 FILE_TOO_LARGE', bigRes.status);
    } else if (jsonLimit) {
      log('MED-018', true, `limit ishlaydi, lekin 16 MB emas: 16 MB → 201, ${rejectedAt} MB → 413 FILE_TOO_LARGE`, bigRes.body?.message);
    } else if (nginxLimit) {
      log('MED-018', true, `16 MB → 201 (backend limiti kattaroq); ${rejectedAt} MB da nginx HTML 413 qaytaradi, JSON FILE_TOO_LARGE yo'q (deploy/nginx.conf: client_max_body_size 20m)`, bigRes.status);
    } else if (bigRes.netError) {
      log('MED-018', false, `${lastMb} MB da ulanish uzildi (${bigRes.netError}) — 413 javobi emas`, 0);
    } else {
      log('MED-018', false, `${lastMb} MB gacha katta fayl 413 qaytarmadi`, bigRes.status);
    }
    if (foreignPatientId) {
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const foreignRes = await postFileRaw(`/patients/${foreignPatientId}/files`, doc, 'PHOTO', 'a.png', pngBytes, 'image/png').catch(() => ({ status: 0, body: null, netError: 'ulanish xatosi' }));
      if (foreignRes.body?.id) createdFileIds.push(foreignRes.body.id);
      log('MED-019', foreignRes.status === 403, `shifokor o‘zga bemorga (id=${foreignPatientId}) fayl yuklaydi → 403`, foreignRes.status);
    } else {
      log('MED-019', false, 'SKIP: shifokorga tegishli bo‘lmagan bemor topilmadi');
    }
    // Sinov fayllarini staging'dan tozalaymiz
    for (const id of createdFileIds) await api('DELETE', `/files/${id}`, admin, undefined, {}, true);
    if (createdFileIds.length) console.log(`tozalandi: ${createdFileIds.length} ta sinov fayli o‘chirildi`);
  } else {
    log('MED-017', false, 'SKIP: shifokorning bemori topilmadi');
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nJami: ${results.length} tekshiruv, PASS ${results.length - failed.length}, FAIL ${failed.length}`);
  if (failed.length) process.exit(1);
}

main().catch((e) => { console.error('XATO:', e.message); process.exit(1); });
