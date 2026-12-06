import assert from 'node:assert/strict';
import { PrismaService } from '../dist/prisma/prisma.service.js';
import { AppointmentsService } from '../dist/appointments/appointments.service.js';
import { exclusionConflictKind, isDatabaseDeadlock } from '../dist/appointments/appointment-conflict.js';
import { tashkentDay, tashkentWeekdayAndMinute } from '../dist/appointments/appointment-time.js';
import { AppointmentStatus, Role } from '../dist/generated/prisma/client.js';
import { NestFactory } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL majburiy');
const prisma = new PrismaService({ get: () => process.env.DATABASE_URL });
const service = new AppointmentsService(prisma);
const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const created = { userIds: [], patientId: null, chairId: null };
let app;

try {
  await prisma.$connect();
  const admin = await prisma.user.create({ data: {
    username: `t29_admin_${suffix}`, fullName: 'T29 Test Admin', passwordHash: 'unused-test-hash',
    roles: [Role.ADMIN], mustChangePassword: false,
  } });
  created.userIds.push(admin.id);
  const doctors = [];
  for (let i = 0; i < 2; i++) {
    const doctor = await prisma.user.create({ data: {
      username: `t29_doctor_${i}_${suffix}`, fullName: `T29 Test Doctor ${i}`,
      passwordHash: 'unused-test-hash', roles: [Role.DOCTOR], mustChangePassword: false,
    } });
    created.userIds.push(doctor.id);
    doctors.push(doctor);
  }
  const patient = await prisma.patient.create({ data: {
    firstName: 'Test', lastName: 'Bemor', phone: '+998900000000', createdById: admin.id,
  } });
  created.patientId = patient.id;
  const chair = await prisma.chair.create({ data: { name: `T29 chair ${suffix}` } });
  created.chairId = chair.id;
  const future = new Date();
  future.setUTCDate(future.getUTCDate() + 2);
  future.setUTCHours(5, 0, 0, 0);
  const end = new Date(future.getTime() + 30 * 60_000);
  for (const doctor of doctors) {
    await prisma.doctorSchedule.create({ data: {
      doctorId: doctor.id, weekday: tashkentWeekdayAndMinute(future).weekday,
      startMinute: 540, endMinute: 1080,
    } });
  }
  const actor = { id: admin.id, roles: [Role.ADMIN] };
  const dto = { patientId: patient.id, doctorId: doctors[0].id,
    startAt: future.toISOString(), endAt: end.toISOString(), chairId: chair.id };

  app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.init();
  const token = new JwtService().sign({ sub: admin.id, username: admin.username },
    { secret: process.env.JWT_ACCESS_SECRET });
  const httpStart = new Date(future.getTime() + 2 * 60 * 60_000);
  const httpEnd = new Date(httpStart.getTime() + 30 * 60_000);
  const httpDto = { ...dto, startAt: httpStart.toISOString(), endAt: httpEnd.toISOString() };
  const httpResponses = await Promise.all([
    request(app.getHttpServer()).post('/api/appointments').set('Authorization', `Bearer ${token}`).send(httpDto),
    request(app.getHttpServer()).post('/api/appointments').set('Authorization', `Bearer ${token}`).send(httpDto),
  ]);
  assert.deepEqual(httpResponses.map((response) => response.status).sort((a, b) => a - b), [201, 409]);
  assert.equal(httpResponses.find((response) => response.status === 409).body.details.conflictWith.startAt,
    httpStart.toISOString());

  const simultaneous = await Promise.allSettled([service.create(dto, actor), service.create(dto, actor)]);
  assert.equal(simultaneous.filter((result) => result.status === 'fulfilled').length, 1);
  const rejected = simultaneous.find((result) => result.status === 'rejected');
  assert.equal(rejected.reason.getStatus(), 409);
  assert.equal(rejected.reason.getResponse().code, 'APPOINTMENT_DOCTOR_CONFLICT');

  const booked = simultaneous.find((result) => result.status === 'fulfilled').value;
  await service.changeStatus(booked.id, { status: AppointmentStatus.CANCELLED, reason: 'Test' }, actor);
  const replacement = await service.create(dto, actor);
  assert.ok(replacement.id !== booked.id, 'bekor qilingan qabul joyi bo‘shaydi');
  await assert.rejects(service.create({ ...dto, doctorId: doctors[1].id }, actor),
    (error) => error.getStatus() === 409 && error.getResponse().code === 'APPOINTMENT_CHAIR_CONFLICT');

  const rawStart = new Date(future.getTime() + 60 * 60_000);
  const rawEnd = new Date(rawStart.getTime() + 30 * 60_000);
  const raw = { patientId: patient.id, doctorId: doctors[0].id,
    startAt: rawStart, endAt: rawEnd, createdById: admin.id };
  const databaseRace = await Promise.allSettled([
    prisma.appointment.create({ data: raw }), prisma.appointment.create({ data: raw }),
  ]);
  assert.equal(databaseRace.filter((result) => result.status === 'fulfilled').length, 1,
    'PostgreSQL exclusion constraint parallel INSERT ni himoya qiladi');
  const dbFailure = databaseRace.find((result) => result.status === 'rejected');
  assert.equal(exclusionConflictKind(dbFailure.reason), 'doctor');

  // Qarama-qarshi tartibda advisory lock olish PostgreSQL'da haqiqiy 40P01 beradi.
  const lockA = 173001;
  const lockB = 173002;
  const aReady = Promise.withResolvers();
  const bReady = Promise.withResolvers();
  const left = prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(${lockA})`;
    aReady.resolve();
    await bReady.promise;
    await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(${lockB})`;
  });
  const right = prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(${lockB})`;
    bReady.resolve();
    await aReady.promise;
    await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(${lockA})`;
  });
  const deadlock = await Promise.allSettled([left, right]);
  const failed = deadlock.filter((result) => result.status === 'rejected');
  assert.equal(failed.length, 1, 'PostgreSQL deadlock bitta tranzaksiyani bekor qiladi');
  assert.equal(isDatabaseDeadlock(failed[0].reason), true, 'Prisma ichidagi 40P01 aniqlanadi');
  let attempts = 0;
  const retried = await service.withConflictMapping(doctors[0].id, null, future, end,
    undefined, async () => {
      if (attempts++ === 0) throw failed[0].reason;
      return 'recovered';
    });
  assert.equal(retried, 'recovered');
  assert.equal(attempts, 2, 'yangi tranzaksiya bilan bir marta qayta urinadi');

  const today = tashkentDay(new Date());
  const todayStart = new Date(`${today}T05:00:00Z`);
  const todayEnd = new Date(todayStart.getTime() + 30 * 60_000);
  const noShow = await prisma.appointment.create({ data: {
    patientId: patient.id, doctorId: doctors[0].id, chairId: chair.id,
    startAt: todayStart, endAt: todayEnd, createdById: admin.id, status: AppointmentStatus.NO_SHOW,
  } });
  await prisma.appointment.create({ data: {
    patientId: patient.id, doctorId: doctors[0].id, chairId: chair.id,
    startAt: todayStart, endAt: todayEnd, createdById: admin.id,
  } });
  await assert.rejects(service.changeStatus(noShow.id, { status: AppointmentStatus.ARRIVED }, actor),
    (error) => error.getStatus() === 409);
  console.log('T-29 PostgreSQL integration: parallel, cancelled, chair, 23P01, NO_SHOW -> ARRIVED OK');
} finally {
  if (app) await app.close();
  if (created.patientId) await prisma.appointment.deleteMany({ where: { patientId: created.patientId } });
  if (created.userIds.length) await prisma.auditLog.deleteMany({ where: { actorId: { in: created.userIds } } });
  if (created.userIds.length) await prisma.doctorSchedule.deleteMany({ where: { doctorId: { in: created.userIds } } });
  if (created.patientId) await prisma.patient.delete({ where: { id: created.patientId } });
  if (created.chairId) await prisma.chair.delete({ where: { id: created.chairId } });
  if (created.userIds.length) await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
  await prisma.onModuleDestroy();
}
