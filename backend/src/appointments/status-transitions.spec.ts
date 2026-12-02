import { describe, expect, it } from 'vitest';
import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { AppointmentStatus, Role } from '../generated/prisma/client.js';
import { assertStatusTransition } from './status-transitions.js';
import type { TransitionContext } from './status-transitions.js';

describe('qabul statuslari jadvali', () => {
  const context = (overrides: Partial<TransitionContext> = {}): TransitionContext => ({
    startAt: new Date('2026-12-03T05:00:00.000Z'),
    now: new Date('2026-12-03T06:00:00.000Z'),
    doctorId: 7, actorId: 1, roles: [Role.RECEPTIONIST],
    reason: 'Bemor bekor qildi',
    ...overrides,
  });

  const allowed: Array<[AppointmentStatus, AppointmentStatus, Partial<TransitionContext>]> = [
    [AppointmentStatus.SCHEDULED, AppointmentStatus.ARRIVED, {}],
    [AppointmentStatus.SCHEDULED, AppointmentStatus.CANCELLED, {}],
    [AppointmentStatus.SCHEDULED, AppointmentStatus.NO_SHOW, {}],
    [AppointmentStatus.ARRIVED, AppointmentStatus.SCHEDULED, {}],
    [AppointmentStatus.ARRIVED, AppointmentStatus.CANCELLED, {}],
    [AppointmentStatus.NO_SHOW, AppointmentStatus.ARRIVED, {}],
    [AppointmentStatus.SCHEDULED, AppointmentStatus.IN_PROGRESS, { actorId: 7, roles: [Role.DOCTOR], viaVisits: true }],
    [AppointmentStatus.ARRIVED, AppointmentStatus.IN_PROGRESS, { actorId: 7, roles: [Role.DOCTOR], viaVisits: true }],
    [AppointmentStatus.IN_PROGRESS, AppointmentStatus.COMPLETED, { actorId: 7, roles: [Role.DOCTOR], viaVisits: true }],
  ];

  it.each(allowed)('%s -> %s ruxsat etiladi', (from, to, overrides) => {
    expect(() => assertStatusTransition(from, to, context(overrides))).not.toThrow();
  });

  it('jadvalda bo‘lmagan o‘tish 422', () => {
    expect(() => assertStatusTransition(AppointmentStatus.COMPLETED, AppointmentStatus.ARRIVED, context()))
      .toThrow(UnprocessableEntityException);
  });

  it('rol yetmasa 403', () => {
    expect(() => assertStatusTransition(AppointmentStatus.ARRIVED, AppointmentStatus.SCHEDULED,
      context({ roles: [Role.CASHIER] }))).toThrow(ForbiddenException);
  });

  it('boshqa shifokor tashrif statusini o‘zgartira olmaydi', () => {
    expect(() => assertStatusTransition(AppointmentStatus.ARRIVED, AppointmentStatus.IN_PROGRESS,
      context({ actorId: 8, roles: [Role.DOCTOR], viaVisits: true }))).toThrow(ForbiddenException);
  });

  it('bekor qilish uchun sabab majburiy', () => {
    expect(() => assertStatusTransition(AppointmentStatus.SCHEDULED, AppointmentStatus.CANCELLED,
      context({ reason: ' ' }))).toThrow(UnprocessableEntityException);
    expect(() => assertStatusTransition(AppointmentStatus.ARRIVED, AppointmentStatus.CANCELLED,
      context({ reason: undefined }))).toThrow(UnprocessableEntityException);
  });

  it('tashrif statusi oddiy status endpointidan o‘tmaydi', () => {
    expect(() => assertStatusTransition(AppointmentStatus.SCHEDULED, AppointmentStatus.IN_PROGRESS,
      context({ actorId: 7, roles: [Role.DOCTOR] }))).toThrow(UnprocessableEntityException);
  });
});
