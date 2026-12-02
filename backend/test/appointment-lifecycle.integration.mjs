import assert from 'node:assert/strict';
import { PrismaService } from '../dist/prisma/prisma.service.js';
import { AppointmentsService } from '../dist/appointments/appointments.service.js';
import { tashkentDay, tashkentWeekdayAndMinute } from '../dist/appointments/appointment-time.js';
import { AppointmentStatus, Role, VisitStatus } from '../dist/generated/prisma/client.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL majburiy');
const prisma = new PrismaService({ get: () => process.env.DATABASE_URL });
const appointments = new AppointmentsService(prisma);
const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const created = { userIds: [], patientId: null, chairId: null, visitId: null };

function atDay(offset, hour) {
  const date = new Date(`${tashkentDay(new Date())}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  date.setUTCHours(hour - 5, 0, 0, 0);
  return date;
}

try {
  await prisma.$connect();
  const admin = await prisma.user.create({ data: {
    username: `t28_admin_${suffix}`, fullName: 'T28 Admin', passwordHash: 'unused-test-hash',
    roles: [Role.ADMIN], mustChangePassword: false,
  } });
  created.userIds.push(admin.id);
  const doctor = await prisma.user.create({ data: {
    username: `t28_doctor_${suffix}`, fullName: 'T28 Doctor', passwordHash: 'unused-test-hash',
    roles: [Role.DOCTOR], mustChangePassword: false,
  } });
  created.userIds.push(doctor.id);
  const patient = await prisma.patient.create({ data: {
    firstName: 'Test', lastName: 'Patient', phone: '+998900000000', createdById: admin.id,
  } });
  created.patientId = patient.id;
  const chair = await prisma.chair.create({ data: { name: `T28 chair ${suffix}` } });
  created.chairId = chair.id;
  for (const offset of [0, 1, 2]) {
    await prisma.doctorSchedule.create({ data: {
      doctorId: doctor.id, weekday: tashkentWeekdayAndMinute(atDay(offset, 10)).weekday,
      startMinute: 540, endMinute: 1080,
    } });
  }
  const actor = { id: admin.id, roles: [Role.ADMIN] };
  const todayStart = atDay(0, 10);
  const todayEnd = atDay(0, 10);
  todayEnd.setUTCMinutes(30);
  const dto = { patientId: patient.id, doctorId: doctor.id, chairId: chair.id,
    startAt: todayStart.toISOString(), endAt: todayEnd.toISOString() };

  const booked = await appointments.create(dto, actor);
  assert.equal(booked.status, AppointmentStatus.SCHEDULED);
  assert.equal(booked.patient.id, patient.id);
  assert.equal(booked.doctor.id, doctor.id);
  assert.equal(booked.chair.id, chair.id);
  const arrived = await appointments.changeStatus(booked.id, { status: AppointmentStatus.ARRIVED }, actor);
  assert.equal(arrived.status, AppointmentStatus.ARRIVED);
  assert.ok(arrived.arrivedAt);

  await prisma.$transaction(async (tx) => {
    await appointments.markInProgress(booked.id, tx);
    const visit = await tx.visit.create({ data: {
      appointmentId: booked.id, patientId: patient.id, doctorId: doctor.id,
    } });
    created.visitId = visit.id;
  });
  assert.equal((await appointments.findOne(booked.id, actor)).status, AppointmentStatus.IN_PROGRESS);
  await prisma.$transaction(async (tx) => {
    await tx.visit.update({ where: { id: created.visitId }, data: { status: VisitStatus.COMPLETED } });
    await appointments.markCompleted(booked.id, tx);
  });
  const completed = await appointments.findOne(booked.id, actor);
  assert.equal(completed.status, AppointmentStatus.COMPLETED);
  assert.equal(completed.visitId, created.visitId);
  await assert.rejects(appointments.update(booked.id, { note: 'late change' }, actor),
    (error) => error.getStatus() === 422);

  const nextStart = atDay(1, 11);
  const nextEnd = new Date(nextStart.getTime() + 30 * 60_000);
  const movable = await appointments.create({ ...dto,
    startAt: nextStart.toISOString(), endAt: nextEnd.toISOString() }, actor);
  await prisma.appointment.update({ where: { id: movable.id }, data: { reminderSentAt: new Date() } });
  const movedStart = atDay(2, 11);
  const movedEnd = new Date(movedStart.getTime() + 30 * 60_000);
  const moved = await appointments.update(movable.id,
    { startAt: movedStart.toISOString(), endAt: movedEnd.toISOString() }, actor);
  assert.equal(moved.startAt, movedStart.toISOString());
  assert.equal((await prisma.appointment.findUnique({ where: { id: movable.id } })).reminderSentAt, null);

  const earlyStart = atDay(2, 6);
  await assert.rejects(appointments.create({ ...dto,
    startAt: earlyStart.toISOString(), endAt: new Date(earlyStart.getTime() + 30 * 60_000).toISOString() }, actor),
  (error) => error.getStatus() === 422 && error.getResponse().code === 'OUTSIDE_WORKING_HOURS');
  console.log('T-28 PostgreSQL integration: lifecycle, visitId, reschedule, reminder, working hours OK');
} finally {
  if (created.visitId) await prisma.visit.delete({ where: { id: created.visitId } });
  if (created.patientId) await prisma.appointment.deleteMany({ where: { patientId: created.patientId } });
  if (created.userIds.length) await prisma.auditLog.deleteMany({ where: { actorId: { in: created.userIds } } });
  if (created.userIds.length) await prisma.doctorSchedule.deleteMany({ where: { doctorId: { in: created.userIds } } });
  if (created.patientId) await prisma.patient.delete({ where: { id: created.patientId } });
  if (created.chairId) await prisma.chair.delete({ where: { id: created.chairId } });
  if (created.userIds.length) await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
  await prisma.onModuleDestroy();
}
