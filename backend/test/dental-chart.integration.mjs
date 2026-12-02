import assert from 'node:assert/strict';
import { PrismaService } from '../dist/prisma/prisma.service.js';
import { MedicalAccessService } from '../dist/auth/medical-access.service.js';
import { DentalChartService } from '../dist/dental-chart/dental-chart.service.js';
import { Role, ToothStatus, VisitStatus } from '../dist/generated/prisma/client.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL majburiy');
const prisma = new PrismaService({ get: () => process.env.DATABASE_URL });
const chart = new DentalChartService(prisma, new MedicalAccessService(prisma));
const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const created = { userIds: [], patientId: null, appointmentId: null, visitId: null };

try {
  await prisma.$connect();
  const users = [];
  for (const [name, role] of [['admin', Role.ADMIN], ['doctor', Role.DOCTOR], ['other', Role.DOCTOR]]) {
    const user = await prisma.user.create({ data: {
      username: `t37_${name}_${suffix}`, fullName: `T37 ${name}`,
      passwordHash: 'unused-test-hash', roles: [role], mustChangePassword: false,
    } });
    created.userIds.push(user.id);
    users.push(user);
  }
  const [admin, doctor, other] = users;
  const patient = await prisma.patient.create({ data: {
    firstName: 'Test', lastName: 'Patient', phone: '+998900000000', createdById: admin.id,
  } });
  created.patientId = patient.id;
  const startAt = new Date(Date.now() + 2 * 86_400_000);
  const appointment = await prisma.appointment.create({ data: {
    patientId: patient.id, doctorId: doctor.id, createdById: admin.id,
    startAt, endAt: new Date(startAt.getTime() + 30 * 60_000),
  } });
  created.appointmentId = appointment.id;
  const visit = await prisma.visit.create({ data: {
    appointmentId: appointment.id, patientId: patient.id, doctorId: doctor.id,
  } });
  created.visitId = visit.id;
  const doctorActor = { id: doctor.id, roles: [Role.DOCTOR] };
  const adminActor = { id: admin.id, roles: [Role.ADMIN] };
  const otherActor = { id: other.id, roles: [Role.DOCTOR] };

  await chart.create(patient.id, { toothNumber: 11, status: ToothStatus.CARIES, visitId: visit.id }, doctorActor);
  await chart.create(patient.id, { toothNumber: 11, status: ToothStatus.FILLED, visitId: visit.id }, doctorActor);
  await chart.create(patient.id, { toothNumber: 51, status: ToothStatus.CARIES, visitId: visit.id }, doctorActor);
  const current = await chart.current(patient.id, doctorActor);
  assert.deepEqual(current.map((tooth) => [tooth.toothNumber, tooth.status]), [
    [11, ToothStatus.FILLED], [51, ToothStatus.CARIES],
  ]);
  const history = await chart.history(patient.id, 11, adminActor);
  assert.deepEqual(history.map((tooth) => tooth.status), [ToothStatus.FILLED, ToothStatus.CARIES]);
  await assert.rejects(chart.history(patient.id, 19, adminActor),
    (error) => error.getStatus() === 400);
  await assert.rejects(chart.current(patient.id, otherActor),
    (error) => error.getStatus() === 403);
  await prisma.visit.update({ where: { id: visit.id }, data: { status: VisitStatus.COMPLETED } });
  await assert.rejects(chart.create(patient.id,
    { toothNumber: 12, status: ToothStatus.CARIES, visitId: visit.id }, doctorActor),
  (error) => error.getStatus() === 422);
  console.log('T-37 PostgreSQL integration: latest, history, primary tooth, 400, 403, 422 OK');
} finally {
  if (created.patientId) await prisma.toothRecord.deleteMany({ where: { patientId: created.patientId } });
  if (created.userIds.length) await prisma.auditLog.deleteMany({ where: { actorId: { in: created.userIds } } });
  if (created.visitId) await prisma.visit.delete({ where: { id: created.visitId } });
  if (created.appointmentId) await prisma.appointment.delete({ where: { id: created.appointmentId } });
  if (created.patientId) await prisma.patient.delete({ where: { id: created.patientId } });
  if (created.userIds.length) await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
  await prisma.onModuleDestroy();
}
