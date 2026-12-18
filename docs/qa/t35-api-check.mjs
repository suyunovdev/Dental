// T-35 staging API tekshiruvi: TC-APT-006 / 009 / 010 / 015
// Ishlatish (PowerShell):
//   $env:STAGING_RECEPTIONIST_PASSWORD='...'; $env:STAGING_ADMIN_PASSWORD='...'; node docs/qa/t35-api-check.mjs
// Parollar hech qachon faylga yozilmaydi: faqat env o'zgaruvchilardan o'qiladi.
const BASE = process.env.STAGING_URL || 'https://dental.84-46-252-77.sslip.io';
const API = `${BASE}/api`;
const PWD = {
  receptionist: process.env.STAGING_RECEPTIONIST_PASSWORD,
  admin: process.env.STAGING_ADMIN_PASSWORD,
};
if (!PWD.receptionist || !PWD.admin) {
  console.error('STAGING_RECEPTIONIST_PASSWORD va STAGING_ADMIN_PASSWORD berilmagan');
  process.exit(1);
}

const results = [];
const log = (id, ok, text, extra) => {
  results.push({ id, ok, text, extra });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${id} | ${text}${extra ? ' | ' + JSON.stringify(extra) : ''}`);
};

async function api(method, path, token, body) {
  const started = Date.now();
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const raw = await res.text();
  let json = null;
  try { json = raw ? JSON.parse(raw) : null; } catch { json = { raw }; }
  return { status: res.status, body: json, ms: Date.now() - started };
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

// Toshkent vaqti (UTC+5) bo'yicha sana yordamchilari
const dayOf = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date(iso));
const weekdayOf = (iso) => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  .indexOf(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tashkent', weekday: 'short' }).format(new Date(iso))) + 1;
const at = (day, minute) => new Date(`${day}T00:00:00+05:00`).getTime() + minute * 60000;
const addDays = (n) => {
  const d = new Date(Date.now() + n * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(d);
};
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

async function main() {
  const rec = await login('receptionist');
  const admin = await login('admin');

  // --- ma'lumot tayyorlash: shifokor, kreslo, bemor, ish jadvali ---
  const doctors = listOf((await api('GET', '/doctors', rec)).body);
  const chairs = listOf((await api('GET', '/chairs', rec)).body);
  const patients = listOf((await api('GET', '/patients?page=1&pageSize=5', rec)).body);
  if (!doctors.length) throw new Error('shifokor topilmadi');
  // Staging bazasida bemor yo'q bo'lsa, test uchun 2 ta soxta bemor yaratamiz
  const testPhone = `+99890${String(Date.now()).slice(-7)}`;
  for (let i = patients.length; i < 2; i++) {
    const p = await api('POST', '/patients', rec, {
      firstName: `Test${i + 1}`, lastName: 'T35', phone: `+9989${String(Date.now() + i * 7).slice(-8)}`,
      note: 'T-35 avtomatik test bemori',
    });
    if (p.status !== 201 && p.status !== 200) throw new Error(`bemor yaratilmadi: ${p.status} ${JSON.stringify(p.body)}`);
    patients.push(p.body);
  }
  console.log(`test telefoni ${testPhone}`);
  console.log(`doctor=${doctors[0].id} chairs=${chairs.map((c) => c.id).join(',')} patients=${patients.map((p) => p.id).join(',')}`);

  const doctor = doctors[0];

  // Oldingi urinishdan qolgan test qabullari vaqtni band qilib qo'ymasin — ularni bekor qilamiz
  let cleaned = 0;
  const winFrom = encodeURIComponent(`${addDays(0)}T00:00:00+05:00`);
  const winTo = encodeURIComponent(`${addDays(30)}T23:59:59+05:00`);
  const oldList = await api('GET', `/appointments?from=${winFrom}&to=${winTo}`, rec);
  if (oldList.status !== 200) console.log('eski qabullar ro\'yxati xato:', oldList.status);
  for (const a of listOf(oldList.body)) {
    if (typeof a.note === 'string' && a.note.startsWith('T-35') && a.status !== 'CANCELLED') {
      const r = await api('POST', `/appointments/${a.id}/status`, rec, { status: 'CANCELLED' });
      if (r.status < 300) cleaned++;
    }
  }
  console.log(`eski test qabullari bekor qilindi: ${cleaned} ta`);

  const toMin = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
  const schedule = listOf((await api('GET', `/doctors/${doctor.id}/schedule`, rec)).body);
  const docIdOf = (a) => a.doctorId ?? a.doctor?.id;

  // Bo'sh vaqtni topish yordamchilari: kreslo bandligi emas, shifokor bandligi muhim
  const freeAt = (cand, sp, occ, minute, dur = 30) => {
    const st = at(cand, minute), en = st + dur * 60000;
    return st >= at(cand, sp.startMinute) && en <= at(cand, sp.endMinute)
      && occ.every(([a, b]) => en <= a || st >= b);
  };
  const pickAt = (cand, sp, occ, fromMinute, dur = 30) => {
    for (let m = fromMinute; m + dur <= sp.endMinute; m += 5) if (freeAt(cand, sp, occ, m, dur)) return m;
    return null;
  };

  // 10 kun ichidan bo'sh vaqtlari yetadigan kunni topamiz (4 ta slot + 5 ta tezlik sloti)
  let day = null, slot = null, t1 = null, t2 = null, t3 = null, tFree = null, perf = [];
  for (let i = 1; i <= 10 && !day; i++) {
    const cand = addDays(i);
    const wd = weekdayOf(`${cand}T12:00:00+05:00`);
    const s = schedule.find((x) => x.weekday === wd && x.isWorking);
    if (!s || toMin(s.endTime) - toMin(s.startTime) < 420) continue;
    const sp = { startMinute: toMin(s.startTime), endMinute: toMin(s.endTime) };
    const occ = listOf((await api('GET',
      `/appointments?from=${encodeURIComponent(`${cand}T00:00:00+05:00`)}&to=${encodeURIComponent(`${cand}T23:59:59+05:00`)}`, rec)).body)
      .filter((a) => docIdOf(a) === doctor.id && a.status !== 'CANCELLED')
      .map((a) => [new Date(a.startAt).getTime(), new Date(a.endAt).getTime()]);
    const c1 = pickAt(cand, sp, occ, sp.startMinute);
    console.log(`  ${cand}: band=${occ.length}, birinchi bo'sh=${c1 === null ? '-' : hhmm(c1)}`);
    if (c1 === null) continue;
    const c2 = pickAt(cand, sp, occ, c1 + 45);
    const c3 = c2 === null ? null : pickAt(cand, sp, occ, c2 + 45);
    const c4 = c3 === null ? null : pickAt(cand, sp, occ, c3 + 45);
    if (c4 === null) continue;
    const freeSlots = [];
    let from = c4 + 45;
    while (freeSlots.length < 5) {
      const m = pickAt(cand, sp, occ, from);
      if (m === null) break;
      freeSlots.push(m);
      from = m + 45;
    }
    if (freeSlots.length < 5) continue;
    day = cand; slot = sp; t1 = c1; t2 = c2; t3 = c3; tFree = c4; perf = freeSlots;
  }
  if (!day) throw new Error('bo\'sh vaqtli ish kuni topilmadi (10 kun ichida)');
  const base = t1;
  const outside = slot.startMinute >= 30 ? slot.startMinute - 30 : slot.endMinute + 30;
  console.log(`day=${day} ish vaqti=${hhmm(slot.startMinute)}-${hhmm(slot.endMinute)} slotlar=${[t1, t2, t3, tFree, ...perf].map(hhmm).join(',')}`);

  const chair1 = chairs[0]?.id ?? null;
  const chair2 = chairs[1]?.id ?? chair1;
  const pid1 = patients[0].id;
  const pid2 = patients[1]?.id ?? patients[0].id;
  const made = [];
  // Xato bo'lsa ham yaratilgan qabullar bekor qilinadi (catch ichida chaqiriladi)
  cleanupFn = async () => {
    for (const apptId of made) {
      await api('POST', `/appointments/${apptId}/status`, rec, { status: 'CANCELLED' }).catch(() => null);
    }
    console.log(`cleanup: ${made.length} ta test qabuli CANCELLED qilindi`);
  };

  const create = (token, minute, opts = {}) => api('POST', '/appointments', token, {
    patientId: opts.patientId ?? pid1,
    doctorId: opts.doctorId ?? doctor.id,
    chairId: opts.chairId === undefined ? chair1 : opts.chairId,
    startAt: new Date(at(day, minute)).toISOString(),
    endAt: new Date(at(day, minute) + 30 * 60000).toISOString(),
    note: 'T-35 staging API test',
  });

  // --- TC-APT-006: parallel yozish -> bittasi 201, ikkinchisi 409 ---
  // Query ichida "+05:00" bo'lsa, "+" bo'sh joyga aylanib ketadi — shuning uchun encode qilamiz
  const q = (s) => encodeURIComponent(s);
  const dayList = async () => {
    const r = await api('GET', `/appointments?from=${q(`${day}T00:00:00+05:00`)}&to=${q(`${addDays(11)}T00:00:00+05:00`)}`, rec);
    if (r.status !== 200) console.log('list xato', r.status, JSON.stringify(r.body).slice(0, 200));
    return listOf(r.body);
  };

  const [ra, rb] = await Promise.all([
    create(rec, t1, { chairId: chair1 }),
    create(rec, t1, { patientId: pid2, chairId: chair2 }),
  ]);
  const codes = [ra.status, rb.status].sort();
  if (ra.body?.id) made.push(ra.body.id);
  if (rb.body?.id) made.push(rb.body.id);
  const conflict = [ra, rb].find((r) => r.status === 409);
  log('TC-APT-006', codes[0] === 201 && codes[1] === 409 && conflict?.body?.code === 'APPOINTMENT_DOCTOR_CONFLICT',
    `parallel create: ${codes.join('/')}, code=${conflict?.body?.code ?? '-'}`);
  const sameDay = await dayList();
  const dup = sameDay.filter((a) => docIdOf(a) === doctor.id && new Date(a.startAt).getTime() === at(day, t1)
    && a.status !== 'CANCELLED');
  log('TC-APT-006', dup.length === 1, `bazada shu vaqtda ${dup.length} ta qabul (1 bo'lishi kerak)`);

  // --- TC-APT-009: ko'chirish ---
  const moved = await create(rec, t2);
  if (moved.body?.id) made.push(moved.body.id);
  const id = moved.body?.id;
  log('TC-APT-009', moved.status === 201, `qabul yaratildi (${hhmm(t2)})`, { id, status: moved.status });

  const busy = await api('PATCH', `/appointments/${id}`, rec, {
    startAt: new Date(at(day, t1)).toISOString(), endAt: new Date(at(day, t1) + 30 * 60000).toISOString(),
  });
  log('TC-APT-009', busy.status === 409, `band vaqtga ko'chirish rad etildi`, { status: busy.status, code: busy.body?.code });
  const afterBusy = await api('GET', `/appointments/${id}`, rec);
  log('TC-APT-009', new Date(afterBusy.body?.startAt).getTime() === at(day, t2),
    `rad etilgandan keyin vaqt o'zgarmadi (${dayOf(afterBusy.body?.startAt)} ${new Date(afterBusy.body?.startAt).toISOString()})`);

  const ok = await api('PATCH', `/appointments/${id}`, rec, {
    startAt: new Date(at(day, tFree)).toISOString(), endAt: new Date(at(day, tFree) + 30 * 60000).toISOString(),
  });
  log('TC-APT-009', ok.status === 200 && new Date(ok.body?.startAt).getTime() === at(day, tFree),
    `bo'sh vaqtga ko'chirildi (${hhmm(tFree)})`, { status: ok.status });

  const out = await api('PATCH', `/appointments/${id}`, rec, {
    startAt: new Date(at(day, outside)).toISOString(), endAt: new Date(at(day, outside) + 30 * 60000).toISOString(),
  });
  log('TC-APT-009', out.status === 422 && out.body?.code === 'OUTSIDE_WORKING_HOURS',
    `ish vaqtidan tashqari vaqt rad etildi (${hhmm(outside)})`, { status: out.status, code: out.body?.code });

  // --- TC-APT-010: vaqt zonasi ---
  const tz = await create(rec, t3, { chairId: chair2 });
  if (tz.body?.id) made.push(tz.body.id);
  const startIso = tz.body?.startAt ?? '';
  const uiTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(startIso));
  log('TC-APT-010', tz.status === 201 && startIso.endsWith('Z') && uiTime === hhmm(t3),
    `${hhmm(t3)} (UTC+5) -> ${startIso} (Toshkent ${uiTime})`, { status: tz.status });
  const listed = (await dayList()).filter((a) => dayOf(a.startAt) === day);
  const ordered = listed.every((a, i) => i === 0 || new Date(listed[i - 1].startAt) <= new Date(a.startAt));
  log('TC-APT-010', listed.length > 0 && ordered && listed.every((a) => a.startAt.endsWith('Z')),
    `kunlik ro'yxat ${listed.length} ta, vaqt bo'yicha tartibda, hammasi ISO`);

  // --- TC-APT-015: yozish tezligi <= 60 s ---
  const times = [];
  for (let i = 0; i < 5; i++) {
    const r = await create(rec, perf[i], { patientId: pid2, chairId: chair2 });
    if (r.body?.id) made.push(r.body.id);
    times.push(r.ms);
    if (r.status !== 201) log('TC-APT-015', false, `create #${i + 1} muvaffaqiyatsiz`, { status: r.status });
  }
  log('TC-APT-015', times.every((ms) => ms <= 60000),
    `create vaqtlari: ${times.join(', ')} ms (maks ${Math.max(...times)} ms)`);

  // --- tozalash: test qabullarini bekor qilish ---
  await cleanupFn();
  cleanupFn = null;

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\nXULOSA: ${results.length - failed}/${results.length} PASS`);
  process.exitCode = failed ? 1 : 0;
}

let cleanupFn = null;

main().catch(async (e) => {
  if (cleanupFn) { try { await cleanupFn(); } catch { /* ignore */ } cleanupFn = null; }
  console.error('XATO:', e.message);
  process.exitCode = 1;
});
