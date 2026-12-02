import assert from 'node:assert/strict';
import { PrismaService } from '../dist/prisma/prisma.service.js';
import { TelegramGateway } from '../dist/notifications/telegram.gateway.js';
import { RemindersService } from '../dist/notifications/reminders.service.js';
import { Role } from '../dist/generated/prisma/client.js';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL majburiy');

const config = { get: (key) => ({
  DATABASE_URL: process.env.DATABASE_URL,
  TELEGRAM_BOT_TOKEN: '',
  CLINIC_NAME: 'Test Clinic',
  CLINIC_PHONE: '+998900000000',
})[key] };
const prisma = new PrismaService(config);
const gateway = new TelegramGateway(prisma, config);
const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const created = { userIds: [], patientIds: [], appointmentId: null };

try {
  await prisma.$connect();
  const admin = await prisma.user.create({ data: {
    username: `t52_admin_${suffix}`, fullName: 'T52 Admin', passwordHash: 'test',
    roles: [Role.ADMIN], mustChangePassword: false,
  } });
  created.userIds.push(admin.id);
  const doctor = await prisma.user.create({ data: {
    username: `t52_doctor_${suffix}`, fullName: 'T52 Doctor', passwordHash: 'test',
    roles: [Role.DOCTOR], mustChangePassword: false,
  } });
  created.userIds.push(doctor.id);
  for (const name of ['Ona', 'Bola']) {
    const patient = await prisma.patient.create({ data: {
      firstName: name, lastName: 'T52', phone: '+998901234567', createdById: admin.id,
    } });
    created.patientIds.push(patient.id);
  }

  assert.equal(await gateway.linkContact(123, 124, '+998901234567', 999), 'WRONG_CONTACT');
  assert.equal(await prisma.patient.count({ where: { telegramChatId: '999' } }), 0);
  assert.equal(await gateway.linkContact(123, 123, '90 123 45 67', 999), 'LINKED');
  assert.equal(await prisma.patient.count({ where: { id: { in: created.patientIds }, telegramChatId: '999' } }), 2);

  const now = new Date('2026-12-03T04:00:00.000Z'); // 09:00 Toshkent vaqti
  const startAt = new Date(now.getTime() + 20 * 60 * 60_000);
  const appointment = await prisma.appointment.create({ data: {
    patientId: created.patientIds[0], doctorId: doctor.id, createdById: admin.id,
    startAt, endAt: new Date(startAt.getTime() + 30 * 60_000),
  } });
  created.appointmentId = appointment.id;

  const sent = [];
  const sender = { enabled: true, sendMessage: async (chatId, message) => {
    const claimed = await prisma.appointment.findUnique({ where: { id: appointment.id } });
    assert.ok(claimed.reminderSentAt, 'Telegram chaqirilishidan oldin tranzaksiya commit bo‘lgan');
    sent.push({ chatId, message });
    await new Promise((resolve) => setTimeout(resolve, 5_200));
  } };
  const first = new RemindersService(prisma, sender, config);
  const second = new RemindersService(prisma, sender, config);
  await Promise.all([first.sendDueReminders(now), second.sendDueReminders(now)]);
  assert.equal(sent.length, 1, 'parallel cron faqat bitta eslatma yuboradi');
  assert.equal(sent[0].chatId, '999');
  assert.match(sent[0].message, /Bemor: T52 Ona/);
  assert.ok((await prisma.appointment.findUnique({ where: { id: appointment.id } })).reminderSentAt);
  await first.sendDueReminders(now);
  assert.equal(sent.length, 1, 'keyingi cron eslatmani qayta yubormaydi');
  console.log('T-52 PostgreSQL integration: contact, shared chat, parallel cron, one reminder OK');
} finally {
  if (created.appointmentId) await prisma.appointment.delete({ where: { id: created.appointmentId } });
  if (created.patientIds.length) await prisma.patient.deleteMany({ where: { id: { in: created.patientIds } } });
  if (created.userIds.length) await prisma.user.deleteMany({ where: { id: { in: created.userIds } } });
  await prisma.onModuleDestroy();
}
