// Loyiha holati sahifasi uchun ma'lumot yig'adi: progress/tasklar.csv + progress/holat.json + GitHub (PR, branch).
// Ishga tushirish: GH_TOKEN=... REPO=suyunovdev/Dental node progress/build.mjs _site
// Natija: <out>/index.html va <out>/data.json. Kutubxona kerak emas (Node 24).

import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? join(here, '..', '_site');
const repo = process.env.REPO ?? 'suyunovdev/Dental';
const token = process.env.GH_TOKEN ?? '';

// Foiz qoidasi: bitta task = bitta teng ulush.
const WEIGHT = { done: 100, review: 70, progress: 30, todo: 0 };
const STATUSES = Object.keys(WEIGHT);
const START = '2026-11-19';
const END = '2026-12-30';

// Haftalar — trekerdagi "Reja" varag'i.
const WEEKS = [
  { id: 'H1', name: 'Tayyorgarlik', from: '2026-11-19', to: '2026-11-25', result: "MVP hujjati, DB sxemasi, wireframe'lar, repo va staging" },
  { id: 'H2', name: 'Asos', from: '2026-11-26', to: '2026-12-02', result: "1-demo: tizimga kirish va bemor qo'shish" },
  { id: 'H3', name: 'Qabul', from: '2026-12-03', to: '2026-12-09', result: "Qabul taqvimi va navbat, klinikaga oraliq ko'rsatuv" },
  { id: 'H4', name: 'Tibbiy karta', from: '2026-12-10', to: '2026-12-16', result: "2-demo: shifokor tashrifni to'liq yuritadi" },
  { id: 'H5', name: "To'lov va hisobot", from: '2026-12-17', to: '2026-12-23', result: "Kassa, hisobotlar, eslatma. Feature freeze va to'liq regress" },
  { id: 'H6', name: 'Pilot', from: '2026-12-24', to: '2026-12-30', result: 'Production, klinikada pilot, yakuniy demo 30.12' },
];

// Jamoa — docs/tz/README.md dagi jadval tartibida. Ism faqat birinchi ism (repo ochiq).
const TEAM = [
  { owner: 'Shoxjahon', role: 'Backend-1 · yetakchi', login: 'mabrorov1991-oss' },
  { owner: 'Muhammadyusuf', role: 'Backend-2', login: 'yusuf18081998-blip' },
  { owner: 'Jahongir', role: 'Frontend-1 · yetakchi', login: 'jabduraxmonov2014-a11y' },
  { owner: 'Nurmuhammad', role: 'Frontend-2', login: 'habibullayevnurmuhammad79-a11y' },
  { owner: 'Sanjar', role: 'Dizayner', login: 'z8630549-oss' },
  { owner: 'Diyorbek', role: 'QA/DevOps', login: 'diyooor-000111-dasss' },
  { owner: 'Ilyos', role: 'Mentor · PM', login: 'suyunovdev', mentor: true },
];

// --- CSV (RFC 4180: qo'shtirnoq ichida vergul bo'lishi mumkin) ---
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== '')) rows.push(row);
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? '').trim()])));
}

function tashkentToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
}

// --- GitHub API ---
async function gh(path) {
  const items = [];
  let url = `https://api.github.com/repos/${repo}/${path}${path.includes('?') ? '&' : '?'}per_page=100`;
  while (url) {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!res.ok) throw new Error(`GitHub ${path}: ${res.status} ${await res.text()}`);
    items.push(...(await res.json()));
    const next = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get('link') ?? '');
    url = next ? next[1] : null;
  }
  return items;
}

/** PR sarlavhasidagi hamma task raqami: "T-28/T-29 + T-31/T-32: ..." → [28, 29, 31, 32]. */
function tasksFromTitle(title) {
  return [...(title ?? '').matchAll(/\bT-0*(\d{1,2})\b/gi)].map((m) => Number(m[1]));
}
/** Branch nomidan: feature/T-39-40-42-bemor-kartasi → [39, 40, 42], qa/t35-staging → [35]. */
function tasksFromRef(ref) {
  const m = /(?:^|\/)T-?0*(\d{1,2})((?:-\d{1,2})*)(?=-|$)/i.exec(ref ?? '');
  if (!m) return [];
  return [Number(m[1]), ...m[2].split('-').filter(Boolean).map(Number)];
}

const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
const MENTOR_LOGINS = new Set(TEAM.filter((p) => p.mentor).map((p) => p.login));

async function main() {
  const csv = parseCsv(readFileSync(join(here, 'tasklar.csv'), 'utf8'));
  const holat = JSON.parse(readFileSync(join(here, 'holat.json'), 'utf8')).tasks ?? {};
  const [pulls, branches] = await Promise.all([gh('pulls?state=all'), gh('branches')]);

  // Holat uchun faqat main'ga qaratilgan PR'lar hisobga olinadi. Sarlavhada T-raqam bo'lmasa — branch nomidan.
  // Mualliflar esa har qanday branch'ga merge bo'lgan PR'lardan yig'iladi (o'quvchi PR'i ustoz branch'i orqali
  // main'ga tushgan bo'lishi mumkin, masalan #24 → feature/T-28).
  const prsByTask = new Map();
  const authorsByTask = new Map();
  for (const pr of pulls) {
    const fromTitle = tasksFromTitle(pr.title);
    const nums = new Set(fromTitle.length ? fromTitle : tasksFromRef(pr.head?.ref));
    if (pr.merged_at && LOGIN.test(pr.user?.login ?? '')) {
      for (const n of nums) {
        if (!authorsByTask.has(n)) authorsByTask.set(n, new Set());
        authorsByTask.get(n).add(pr.user.login);
      }
    }
    if (pr.base?.ref !== 'main') continue;
    const state = pr.merged_at ? 'merged' : pr.state; // open | closed | merged
    if (state === 'closed') continue;
    for (const n of nums) {
      if (!prsByTask.has(n)) prsByTask.set(n, []);
      prsByTask.get(n).push({ number: pr.number, state, draft: Boolean(pr.draft), at: pr.merged_at ?? pr.created_at });
    }
  }
  const branchTasks = new Set(branches.flatMap((b) => tasksFromRef(b.name)));

  const today = tashkentToday();

  const tasks = csv.map((r) => {
    const n = Number(r.ID.replace(/\D/g, ''));
    const prs = (prsByTask.get(n) ?? []).sort((a, b) => b.number - a.number);
    const open = prs.filter((p) => p.state === 'open');
    const merged = prs.filter((p) => p.state === 'merged');

    let status = 'todo';
    if (open.length) status = 'review';
    else if (merged.length) status = 'done';
    else if (branchTasks.has(n)) status = 'progress';

    // Ustoz belgisi avtomatik holatni almashtiradi; faqat ochiq PR 'progress'/'todo' ni 'review' ga ko'taradi.
    const mark = holat[r.ID];
    if (mark && STATUSES.includes(mark.holat)) {
      status = mark.holat !== 'done' && open.length ? 'review' : mark.holat;
    }
    // "Ustoz bajardi": task bajarilgan, lekin unga tegishli merge bo'lgan PR'larning hammasini ustoz yozgan.
    // Foizga ta'sir qilmaydi. holat.json da "ustoz": false bilan o'chiriladi.
    const authors = [...(authorsByTask.get(n) ?? [])];
    const byMentor = status === 'done' && mark?.ustoz !== false && !TEAM.find((p) => p.owner === r.Egasi)?.mentor
      && authors.length > 0 && authors.every((a) => MENTOR_LOGINS.has(a));
    return {
      id: r.ID,
      n,
      title: r.Task,
      owner: r.Egasi,
      role: r.Rol,
      week: r.Hafta,
      due: r.Muddat || null,
      priority: r.Ustuvorlik || null,
      result: r.Natija || null,
      contract: r.Kontrakt || null,
      waitsFor: r['Kim kutadi'] || null,
      needs: r.Kerak || null,
      tz: r.TZ || null,
      status,
      note: mark?.izoh ?? null,
      byMentor,
      overdue: status !== 'done' && r.Muddat !== '' && r.Muddat < today,
      prs: [...open, ...merged].map(({ number, state, draft }) => ({ number, state, draft })),
    };
  });

  const mentorOwners = new Set(TEAM.filter((p) => p.mentor).map((p) => p.owner));
  const teamTasks = tasks.filter((t) => !mentorOwners.has(t.owner));
  // Mentor tasklari GitHub'da iz qoldirmaydi: holati holat.json da belgilanmaguncha sahifada ko'rinmaydi.
  const mentorShown = tasks.some((t) => mentorOwners.has(t.owner) && holat[t.id]);

  const pct = (list) => (list.length ? Math.round((list.reduce((s, t) => s + WEIGHT[t.status], 0) / list.length) * 10) / 10 : 0);
  const counts = (list) => Object.fromEntries(STATUSES.map((s) => [s, list.filter((t) => t.status === s).length]));

  const people = TEAM.filter((p) => !p.mentor || mentorShown).map((p) => {
    const mine = tasks.filter((t) => t.owner === p.owner);
    const next = mine.filter((t) => t.status !== 'done' && t.due).sort((a, b) => a.due.localeCompare(b.due))[0];
    return {
      ...p,
      pct: pct(mine),
      counts: counts(mine),
      overdue: mine.filter((t) => t.overdue).length,
      byMentor: mine.filter((t) => t.byMentor).length,
      next: next ? next.id : null,
      tasks: mine.map((t) => t.id),
    };
  });

  const weeks = WEEKS.map((w) => {
    const list = teamTasks.filter((t) => t.week === w.id);
    return { ...w, due: w.to, pct: pct(list), counts: counts(list), total: list.length, tasks: list.map((t) => t.id) };
  });

  const data = {
    repo,
    generatedAt: new Date().toISOString(),
    today,
    start: START,
    end: END,
    weights: WEIGHT,
    overall: {
      pct: pct(teamTasks),
      counts: counts(teamTasks),
      total: teamTasks.length,
      overdue: teamTasks.filter((t) => t.overdue).length,
      byMentor: teamTasks.filter((t) => t.byMentor).length,
    },
    weeks,
    people,
    tasks: tasks.filter((t) => !mentorOwners.has(t.owner) || mentorShown),
  };

  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'data.json'), JSON.stringify(data));
  copyFileSync(join(here, 'index.html'), join(out, 'index.html'));
  console.log(`tayyor: ${teamTasks.length} task, umumiy ${data.overall.pct}% → ${out}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
