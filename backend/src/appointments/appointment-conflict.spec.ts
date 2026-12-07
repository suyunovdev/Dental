import { describe, expect, it, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { AppointmentStatus, type Prisma } from '../generated/prisma/client.js';
import {
  assertNoAppointmentConflict, exclusionConflictKind, isDatabaseDeadlock, windowsOverlap,
} from './appointment-conflict.js';

describe('qabul vaqt to‘qnashuvi', () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 3, 5, minute));

  it.each([
    [0, 30, 30, 60, false],
    [0, 30, 29, 60, true],
    [0, 60, 10, 30, true],
    [10, 30, 0, 60, true],
  ])('%i-%i va %i-%i overlap = %s', (a, b, c, d, result) => {
    expect(windowsOverlap(at(a), at(b), at(c), at(d))).toBe(result);
  });

  it('doktor band bo‘lsa 409 va conflictWith vaqtini qaytaradi', async () => {
    const findFirst = vi.fn().mockResolvedValueOnce({ id: 15, startAt: at(0), endAt: at(30) });
    const tx = { appointment: { findFirst } } as unknown as Prisma.TransactionClient;
    await expect(assertNoAppointmentConflict(tx, 3, null, at(10), at(40))).rejects.toMatchObject({
      response: { statusCode: 409, code: 'APPOINTMENT_DOCTOR_CONFLICT',
        details: { conflictWith: { id: 15, startAt: at(0).toISOString() } } },
    });
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ doctorId: 3, status: { in: expect.arrayContaining([AppointmentStatus.COMPLETED]) } }),
    }));
  });

  it('kreslo band bo‘lsa 409; bekor qilinganlar queryga kirmaydi', async () => {
    const findFirst = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 16, startAt: at(0), endAt: at(30) });
    const tx = { appointment: { findFirst } } as unknown as Prisma.TransactionClient;
    await expect(assertNoAppointmentConflict(tx, 3, 2, at(10), at(40), 8)).rejects.toBeInstanceOf(ConflictException);
    expect(findFirst.mock.calls[1][0].where).toMatchObject({ chairId: 2, id: { not: 8 } });
    expect(findFirst.mock.calls[1][0].where.status.in).not.toContain(AppointmentStatus.CANCELLED);
    expect(findFirst.mock.calls[1][0].where.status.in).not.toContain(AppointmentStatus.NO_SHOW);
  });

  it('23P01 constraint Prisma adapter erroridan aniqlanadi', () => {
    expect(exclusionConflictKind({ code: 'P2010', meta: { code: '23P01', message: 'appointment_doctor_no_overlap' } }))
      .toBe('doctor');
    expect(exclusionConflictKind({ cause: { kind: 'postgres', code: '23P01', message: 'appointment_chair_no_overlap' } }))
      .toBe('chair');
    expect(exclusionConflictKind({ code: '23505', message: 'appointment_doctor_no_overlap' })).toBeNull();
  });

  it('40P01 deadlock Prisma adapter cause ichidan aniqlanadi', () => {
    expect(isDatabaseDeadlock({ code: 'P2010', meta: { cause: { code: '40P01' } } })).toBe(true);
    expect(isDatabaseDeadlock({ code: '23P01' })).toBe(false);
  });
});
