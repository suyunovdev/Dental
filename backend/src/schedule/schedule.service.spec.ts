import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { ErrorCode } from '../common/errors.js';
import { Role } from '../generated/prisma/client.js';
import { ScheduleService } from './schedule.service.js';

// 2026-12-07 — dushanba. Toshkent = UTC+5
const tk = (hhmm: string, date = '2026-12-07') => new Date(`${date}T${hhmm}:00+05:00`);
const week = (over: Partial<Record<number, [string, string] | null>> = {}) =>
  [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
    const v = weekday in over ? over[weekday] : weekday <= 5 ? (['09:00', '18:00'] as [string, string]) : null;
    return v
      ? { weekday, isWorking: true, startTime: v[0], endTime: v[1] }
      : { weekday, isWorking: false, startTime: null, endTime: null };
  });

describe('ScheduleService (T-30)', () => {
  const prisma = {
    user: { findUnique: vi.fn() },
    doctorSchedule: { findUnique: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const audit = { log: vi.fn() };
  let service: ScheduleService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops));
    prisma.user.findUnique.mockResolvedValue({ id: 4, roles: [Role.DOCTOR] });
    prisma.doctorSchedule.findMany.mockResolvedValue([]);
    // dushanba 09:00–18:00
    prisma.doctorSchedule.findUnique.mockImplementation(({ where }) =>
      Promise.resolve(
        where.doctorId_weekday.weekday === 1 ? { weekday: 1, startMinute: 540, endMinute: 1080 } : null,
      ),
    );
    service = new ScheduleService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  });

  describe('assertWithinWorkingHours', () => {
    it('09:00 boshlanish — o\'tadi', async () => {
      await expect(service.assertWithinWorkingHours(4, tk('09:00'), tk('09:30'))).resolves.toBeUndefined();
    });
    it('17:45–18:00 — o\'tadi', async () => {
      await expect(service.assertWithinWorkingHours(4, tk('17:45'), tk('18:00'))).resolves.toBeUndefined();
    });
    it('17:45–18:15 — o\'tmaydi, details\'da ish vaqti', async () => {
      await expect(service.assertWithinWorkingHours(4, tk('17:45'), tk('18:15'))).rejects.toMatchObject({
        code: ErrorCode.OUTSIDE_WORKING_HOURS,
        details: { weekday: 1, workingHours: '09:00–18:00' },
      });
    });
    it('08:55 boshlanish — o\'tmaydi', async () => {
      await expect(service.assertWithinWorkingHours(4, tk('08:55'), tk('09:30'))).rejects.toMatchObject({
        code: ErrorCode.OUTSIDE_WORKING_HOURS,
      });
    });
    it('yarim tundan o\'tadigan qabul — o\'tmaydi', async () => {
      await expect(
        service.assertWithinWorkingHours(4, tk('23:30'), tk('00:30', '2026-12-08')),
      ).rejects.toMatchObject({ code: ErrorCode.OUTSIDE_WORKING_HOURS });
    });
    it('dam olish kuni (yakshanba) — o\'tmaydi', async () => {
      await expect(
        service.assertWithinWorkingHours(4, tk('10:00', '2026-12-13'), tk('10:30', '2026-12-13')),
      ).rejects.toMatchObject({ code: ErrorCode.OUTSIDE_WORKING_HOURS, details: { weekday: 7, workingHours: null } });
    });
  });

  describe('setSchedule', () => {
    it('7 kun saqlanadi, ishlamaydigan kun qatori yozilmaydi', async () => {
      await service.setSchedule(4, week(), 1);
      const rows = prisma.doctorSchedule.createMany.mock.calls[0][0].data;
      expect(rows).toHaveLength(5);
      expect(rows[0]).toEqual({ doctorId: 4, weekday: 1, startMinute: 540, endMinute: 1080 });
      expect(audit.log).toHaveBeenCalled();
    });
    it('7 tadan kam yoki takroriy kun → 400', async () => {
      await expect(service.setSchedule(4, week().slice(0, 6), 1)).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
      const dup = week();
      dup[6] = { ...dup[0] };
      await expect(service.setSchedule(4, dup, 1)).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
    });
    it('boshlanish >= tugash → 400', async () => {
      await expect(service.setSchedule(4, week({ 1: ['18:00', '09:00'] }), 1)).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
      });
    });
    it('5 daqiqa qadamdan tashqari → 400', async () => {
      await expect(service.setSchedule(4, week({ 1: ['09:03', '18:00'] }), 1)).rejects.toMatchObject({
        code: ErrorCode.VALIDATION_ERROR,
      });
    });
    it('shifokor bo\'lmagan xodim → 404', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 3, roles: [Role.CASHIER] });
      await expect(service.getSchedule(3)).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });
    });
  });
});
