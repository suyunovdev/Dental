// T-47: haqiqiy Postgres'da parallel to'lovlar (SELECT … FOR UPDATE va Idempotency-Key)
// Ishga tushirish: npm run build && DATABASE_URL=... node test/payments.integration.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../dist/prisma/prisma.service.js';
import { AuditService } from '../dist/audit/audit.service.js';
import { PaymentsService } from '../dist/payments/payments.service.js';
import { Role, VisitStatus } from '../dist/generated/prisma/client.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL majburiy');
const prisma = new PrismaService({ get: () => process.env.DATABASE_URL });
const config = {
  get: (k) =>
    ({
      CASHIER_MAX_DISCOUNT_PERCENT: 10,
      CLINIC_NAME: 'Test',
      CLINIC_PHONE: '+998',
    })[k],
};
const payments = new PaymentsService(prisma, new AuditService(prisma), config);
const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const created = {
  userIds: [],
  patientId: null,
  appointmentId: null,
  visitId: null,
};

try {
  await prisma.$connect();
  const mk = async (name, role) => {
    const u = await prisma.user.create({
      data: {
        username: `t47_${name}_${suffix}`,
        fullName: `T47 ${name}`,
        passwordHash: 'x',
        roles: [role],
        mustChangePassword: false,
      },
    });
    created.userIds.push(u.id);
    return u;
  };
  const admin = await mk('admin', Role.ADMIN);
  const doctor = await mk('doctor', Role.DOCTOR);
  const k1 = await mk('kassir1', Role.CASHIER);
  const k2 = await mk('kassir2', Role.CASHIER);
  const patient = await prisma.patient.create({
    data: {
      firstName: 'Pul',
      lastName: 'Sinov',
      phone: '+998900000047',
      createdById: admin.id,
    },
  });
  created.patientId = patient.id;
  const startAt = new Date(Date.now() - 3_600_000);
  const appointment = await prisma.appointment.create({
    data: {
      patientId: patient.id,
      doctorId: doctor.id,
      createdById: admin.id,
      startAt,
      endAt: new Date(startAt.getTime() + 1_800_000),
      status: 'COMPLETED',
    },
  });
  created.appointmentId = appointment.id;
  const visit = await prisma.visit.create({
    data: {
      appointmentId: appointment.id,
      patientId: patient.id,
      doctorId: doctor.id,
      status: VisitStatus.COMPLETED,
      completedAt: new Date(),
      subtotal: 500000,
      total: 500000,
    },
  });
  created.visitId = visit.id;
  const actor = (u) => ({ id: u.id, roles: u.roles });

  // 1) Ikki kassir bir vaqtda butun qarzni (500 000) to'laydi — faqat bittasi o'tadi
  const res = await Promise.allSettled([
    payments.pay(
      { visitId: visit.id, amount: 500000, method: 'CASH' },
      randomUUID(),
      actor(k1),
    ),
    payments.pay(
      { visitId: visit.id, amount: 500000, method: 'CARD' },
      randomUUID(),
      actor(k2),
    ),
  ]);
  assert.equal(
    res.filter((r) => r.status === 'fulfilled').length,
    1,
    "faqat bitta to'lov o'tishi kerak",
  );
  assert.equal(
    res.find((r) => r.status === 'rejected').reason.code,
    'PAYMENT_EXCEEDS_DEBT',
  );
  assert.equal((await payments.getVisitBalance(visit.id)).debt, 0);

  // 2) Qaytarish 100 000 → qarz 100 000
  const paid = res.find((r) => r.status === 'fulfilled').value.payment;
  await payments.refund(
    paid.id,
    { amount: 100000, reason: 'Xato summa' },
    actor(admin),
  );
  assert.equal((await payments.getVisitBalance(visit.id)).debt, 100000);

  // 3) Bir xil kalit bilan 5 ta parallel so'rov → bitta to'lov
  const key = randomUUID();
  const same = await Promise.all(
    Array.from({ length: 5 }, () =>
      payments.pay(
        { visitId: visit.id, amount: 40000, method: 'CASH' },
        key,
        actor(k1),
      ),
    ),
  );
  assert.equal(
    new Set(same.map((r) => r.payment.id)).size,
    1,
    "bitta to'lov yaratilishi kerak",
  );
  assert.equal(same.filter((r) => r.created).length, 1);
  assert.equal(
    await prisma.payment.count({ where: { clientRequestId: key } }),
    1,
  );
  assert.equal((await payments.getVisitBalance(visit.id)).debt, 60000);

  // 4) Bemor balansi va chek
  const bal = await payments.getPatientBalance(patient.id);
  assert.deepEqual(
    [bal.totalBilled, bal.totalPaid, bal.debt],
    [500000, 440000, 60000],
  );
  const receipt = await payments.receipt(same[0].payment.id);
  assert.equal(receipt.receiptNo, String(same[0].payment.id).padStart(6, '0'));
  assert.deepEqual(
    [receipt.paidNow, receipt.paidTotal, receipt.debtLeft],
    [40000, 440000, 60000],
  );

  // 5) To'lovdan keyin chegirma — 422
  await assert.rejects(
    payments.discount(visit.id, { amount: 1000, reason: 'Kech' }, actor(admin)),
    (e) => e.code === 'DISCOUNT_NOT_ALLOWED',
  );
  console.log(
    "T-47 integration: parallel to'lov, qaytarish, idempotentlik, balans, chek — OK",
  );
} finally {
  if (created.visitId) {
    await prisma.payment.deleteMany({ where: { visitId: created.visitId } });
    await prisma.visit.delete({ where: { id: created.visitId } });
  }
  if (created.appointmentId)
    await prisma.appointment.delete({ where: { id: created.appointmentId } });
  if (created.patientId)
    await prisma.patient.delete({ where: { id: created.patientId } });
  if (created.userIds.length) {
    await prisma.auditLog.deleteMany({
      where: { actorId: { in: created.userIds } },
    });
    await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
  }
  await prisma.$disconnect();
}
