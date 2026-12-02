// T-48/T-49: hisobotlar haqiqiy Postgres'da — ulush formulalari, Toshkent kun chegarasi, solishtirish testi
// Ishga tushirish: npm run build && DATABASE_URL=... node test/reports.integration.mjs
import assert from 'node:assert/strict';
import { PrismaService } from '../dist/prisma/prisma.service.js';
import { AuditService } from '../dist/audit/audit.service.js';
import { PaymentsService } from '../dist/payments/payments.service.js';
import { ReportsService } from '../dist/reports/reports.service.js';
import { Role, VisitStatus } from '../dist/generated/prisma/client.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL majburiy');
const prisma = new PrismaService({ get: () => process.env.DATABASE_URL });
const config = {
  get: (k) =>
    ({
      CASHIER_MAX_DISCOUNT_PERCENT: 10,
      CLINIC_NAME: 'T',
      CLINIC_PHONE: '+998',
      CLINIC_TIMEZONE: 'Asia/Tashkent',
    })[k],
};
const reports = new ReportsService(prisma, config);
const payments = new PaymentsService(prisma, new AuditService(prisma), config);
const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const made = { users: [], patients: [], appointments: [], visits: [] };
// Toshkent vaqti (UTC+5) → Date
const tk = (s) => new Date(`${s}+05:00`);
const FROM = '2025-03-10',
  TO = '2025-03-11';

try {
  await prisma.$connect();
  const user = async (name, role, sharePercent = null) => {
    const u = await prisma.user.create({
      data: {
        username: `t48_${name}_${suffix}`,
        fullName: `T48 ${name}`,
        passwordHash: 'x',
        roles: [role],
        mustChangePassword: false,
        sharePercent,
      },
    });
    made.users.push(u.id);
    return u;
  };
  const admin = await user('admin', Role.ADMIN);
  const kassir = await user('kassir', Role.CASHIER);
  const d1 = await user('d1', Role.DOCTOR, 30);
  const d2 = await user('d2', Role.DOCTOR, 40);
  const patient = await prisma.patient.create({
    data: {
      firstName: 'Hisobot',
      lastName: 'Sinov',
      phone: '+998900000048',
      createdById: admin.id,
    },
  });
  made.patients.push(patient.id);

  const visit = async (doctor, completedAt, subtotal, discount = 0) => {
    const a = await prisma.appointment.create({
      data: {
        patientId: patient.id,
        doctorId: doctor.id,
        createdById: admin.id,
        startAt: new Date(completedAt.getTime() - 1_800_000),
        endAt: completedAt,
        status: 'COMPLETED',
      },
    });
    made.appointments.push(a.id);
    const v = await prisma.visit.create({
      data: {
        appointmentId: a.id,
        patientId: patient.id,
        doctorId: doctor.id,
        status: VisitStatus.COMPLETED,
        startedAt: a.startAt,
        completedAt,
        subtotal,
        discountAmount: discount,
        total: subtotal - discount,
        doctorSharePercent: doctor.sharePercent,
      },
    });
    made.visits.push(v.id);
    return v;
  };
  const pay = (v, amount, method, at, type = 'PAYMENT', refundOfId = null) =>
    prisma.payment.create({
      data: {
        visitId: v.id,
        patientId: patient.id,
        type,
        method,
        amount,
        cashierId: kassir.id,
        createdAt: at,
        refundOfId,
        reason: refundOfId ? 'Xato' : null,
      },
    });

  const A = await visit(d1, tk('2025-03-11T23:30:00'), 550000, 50000); // davr oxiri 23:30 — kiradi
  const B = await visit(d1, tk('2025-03-12T00:10:00'), 300000); // ertasi 00:10 — kirmaydi
  const C = await visit(d2, tk('2025-03-10T10:00:00'), 200000);
  const pA = await pay(A, 200000, 'CASH', tk('2025-03-11T23:40:00'));
  await pay(A, 50000, 'CASH', tk('2025-03-11T23:50:00'), 'REFUND', pA.id);
  await pay(C, 200000, 'CARD', tk('2025-03-10T12:00:00'));
  await pay(B, 100000, 'TRANSFER', tk('2025-03-12T00:20:00')); // davrdan tashqarida

  // Foiz keyin o'zgarsa — eski tashriflar ulushi o'zgarmaydi (nusxa)
  await prisma.user.update({
    where: { id: d1.id },
    data: { sharePercent: 90 },
  });

  const doc = await reports.doctors(FROM, TO);
  const r1 = doc.find((r) => r.doctor.id === d1.id);
  const r2 = doc.find((r) => r.doctor.id === d2.id);
  assert.deepEqual(
    [
      r1.visitsCount,
      r1.billed,
      r1.billedShare,
      r1.collected,
      r1.collectedShare,
    ],
    [1, 500000, 150000, 150000, 60000 - 15000],
    'd1 ulushi (30%, chegirma, qaytarish, 00:10 kirmaydi)',
  );
  assert.deepEqual(
    [
      r2.visitsCount,
      r2.billed,
      r2.billedShare,
      r2.collected,
      r2.collectedShare,
    ],
    [1, 200000, 80000, 200000, 80000],
  );

  const daily = await reports.dailyRevenue(FROM, TO);
  assert.equal(daily.length, 2, "to'lovsiz kun ham qaytadi");
  // Davrdagi boshqa (seed) to'lovlar bo'lmasligi uchun eski sana tanlangan — baribir solishtirish umumiy
  const list = await payments.list({
    from: tk(`${FROM}T00:00:00`).toISOString(),
    to: tk('2025-03-12T00:00:00').toISOString(),
    page: 1,
    pageSize: 100,
  });
  const sumNet = daily.reduce((s, r) => s + r.net, 0);
  assert.equal(
    sumNet,
    list.totals.net,
    'Σ daily-revenue.net = /payments totals.net',
  );
  const d10 = daily.find((r) => r.date === FROM),
    d11 = daily.find((r) => r.date === TO);
  assert.ok(d10.card >= 200000 && d11.cash >= 200000 && d11.refunds >= 50000);

  const empty = await reports.dailyRevenue('2024-02-28', '2024-03-01');
  assert.deepEqual(
    empty.map((r) => r.date),
    ['2024-02-28', '2024-02-29', '2024-03-01'],
    'kabisa yili, nollar bilan',
  );

  // Qarzdorlar = bemor balansi (bir xil formula)
  const bal = await payments.getPatientBalance(patient.id);
  const debtors = await reports.debtors(
    { page: 1, pageSize: 100, minDebt: 1 },
    true,
  );
  const mine = debtors.items.find((r) => r.patient.id === patient.id);
  assert.equal(mine.debt, bal.debt);
  assert.equal(bal.debt, 500000 - 150000 + (300000 - 100000) + 0);
  assert.equal(mine.unpaidVisits, 2);

  const summary = await reports.summary(TO);
  assert.equal(summary.date, TO);
  assert.ok(summary.visitsCompleted >= 1);
  await assert.rejects(reports.dailyRevenue('2025-01-01', '2026-03-01'), /366/);
  await assert.rejects(reports.dailyRevenue('2025-02-30', '2025-03-01'));
  console.log(
    'T-48/T-49 integration: ulush, kun chegarasi, solishtirish, qarzdorlar — OK',
  );
} finally {
  if (made.visits.length) {
    await prisma.payment.deleteMany({
      where: { visitId: { in: made.visits }, refundOfId: { not: null } },
    });
    await prisma.payment.deleteMany({
      where: { visitId: { in: made.visits } },
    });
    await prisma.visit.deleteMany({ where: { id: { in: made.visits } } });
  }
  if (made.appointments.length)
    await prisma.appointment.deleteMany({
      where: { id: { in: made.appointments } },
    });
  if (made.patients.length)
    await prisma.patient.deleteMany({ where: { id: { in: made.patients } } });
  if (made.users.length) {
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: made.users } },
    });
    await prisma.user.deleteMany({ where: { id: { in: made.users } } });
  }
  await prisma.$disconnect();
}
