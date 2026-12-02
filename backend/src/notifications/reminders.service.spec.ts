import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { TelegramGateway } from './telegram.gateway.js';
import { RemindersService } from './reminders.service.js';
import { AppointmentStatus } from '../generated/prisma/client.js';

describe('RemindersService', () => {
  const now = new Date('2026-12-03T05:00:00Z');
  const appointment = {
    id: 5, status: AppointmentStatus.SCHEDULED,
    startAt: new Date('2026-12-04T05:00:00Z'), reminderSentAt: null,
    patient: { firstName: 'Ali', lastName: 'Valiyev', middleName: null, telegramChatId: '123' },
    doctor: { fullName: 'Doktor' },
  };

  function setup(locked = [{ id: 5 }]) {
    const findMany = vi.fn().mockResolvedValue([{ id: 5 }]);
    const findUnique = vi.fn().mockResolvedValue(appointment);
    const update = vi.fn().mockResolvedValue({});
    const queryRaw = vi.fn().mockResolvedValue(locked);
    const tx = {
      $queryRaw: queryRaw,
      appointment: { findUnique, update },
      patient: { count: vi.fn().mockResolvedValue(2) },
    };
    let transactionActive = false;
    const prisma = { appointment: { findMany }, $transaction: vi.fn(async (work) => {
      transactionActive = true;
      try { return await work(tx); } finally { transactionActive = false; }
    }) };
    const telegram = { enabled: true, sendMessage: vi.fn().mockResolvedValue(undefined) };
    const config = { get: (key: string) => key === 'CLINIC_NAME' ? 'Test' : '+998901234567' };
    const service = new RemindersService(prisma as unknown as PrismaService,
      telegram as unknown as TelegramGateway, config as unknown as ConfigService);
    return { service, findMany, findUnique, update, queryRaw, telegram, tx,
      isTransactionActive: () => transactionActive };
  }

  it('token bo‘lmasa yoki Toshkent ish soatidan tashqari bo‘lsa DB o‘qilmaydi', async () => {
    const { service, findMany, telegram } = setup();
    telegram.enabled = false;
    await service.sendDueReminders(now);
    telegram.enabled = true;
    await service.sendDueReminders(new Date('2026-12-03T17:00:00Z'));
    expect(findMany).not.toHaveBeenCalled();
  });

  it('24 soat oldin yuboradi, bir chatdagi bemor ismini yozadi va vaqtni belgilaydi', async () => {
    const { service, findMany, update, telegram } = setup();
    await service.sendDueReminders(now);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: AppointmentStatus.SCHEDULED, reminderSentAt: null,
        startAt: { gte: new Date('2026-12-03T07:00:00Z'), lte: new Date('2026-12-04T05:00:00Z') } }),
    }));
    expect(telegram.sendMessage).toHaveBeenCalledOnce();
    expect(telegram.sendMessage).toHaveBeenCalledWith('123', expect.stringContaining('Bemor: Valiyev Ali.'));
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 5 }, data: { reminderSentAt: expect.any(Date) },
    }));
    expect(update.mock.invocationCallOrder[0]).toBeLessThan(telegram.sendMessage.mock.invocationCallOrder[0]);
  });

  it('sekin Telegram javobini tranzaksiyadan tashqarida kutadi', async () => {
    const { service, telegram, update, isTransactionActive } = setup();
    telegram.sendMessage.mockImplementationOnce(async () => {
      expect(isTransactionActive()).toBe(false);
      expect(update).toHaveBeenCalledOnce();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    await service.sendDueReminders(now);
    expect(telegram.sendMessage).toHaveBeenCalledOnce();
  });

  it('ikkinchi worker lock olmasa takror yubormaydi', async () => {
    const { service, telegram, queryRaw, update } = setup([]);
    await service.sendDueReminders(now);
    expect(queryRaw).toHaveBeenCalledOnce();
    expect(telegram.sendMessage).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('qabul bekor qilingan bo‘lsa lockdan keyin yubormaydi', async () => {
    const { service, telegram, findUnique } = setup();
    findUnique.mockResolvedValueOnce({ ...appointment, status: AppointmentStatus.CANCELLED });
    await service.sendDueReminders(now);
    expect(telegram.sendMessage).not.toHaveBeenCalled();
  });

  it('Telegram xatosi ilovani yiqitmaydi va belgi saqlanib, takror yuborilmaydi', async () => {
    const { service, telegram, update } = setup();
    telegram.sendMessage.mockRejectedValueOnce(new Error('blocked'));
    await expect(service.sendDueReminders(now)).resolves.toBeUndefined();
    expect(update).toHaveBeenCalledOnce();
  });
});
