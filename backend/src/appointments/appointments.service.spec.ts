import { describe, expect, it, vi } from 'vitest';
import { UnprocessableEntityException } from '@nestjs/common';
import { AppointmentStatus, Role } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AppointmentsService } from './appointments.service.js';
import { tashkentWeekdayAndMinute } from './appointment-time.js';

const receptionist = { id: 1, roles: [Role.RECEPTIONIST], fullName: 'R', username: 'r',
  isActive: true, mustChangePassword: false };

describe('AppointmentsService', () => {
  it('DOCTOR ro‘yxatida query doctorId ni o‘z ID siga almashtiradi', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new AppointmentsService({ appointment: { findMany } } as unknown as PrismaService);
    await service.findAll({ from: '2026-12-01T00:00:00Z', to: '2026-12-02T00:00:00Z', doctorId: 99 },
      { ...receptionist, id: 7, roles: [Role.DOCTOR] });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ doctorId: 7 }) }));
  });

  it('yaratish qabulni va auditni bir tranzaksiyada yozadi', async () => {
    const startAt = new Date();
    startAt.setUTCDate(startAt.getUTCDate() + 2);
    startAt.setUTCHours(5, 0, 0, 0);
    const endAt = new Date(startAt.getTime() + 30 * 60_000);
    const create = vi.fn().mockImplementation(({ data }) => Promise.resolve({
      ...data, id: 10, status: AppointmentStatus.SCHEDULED, cancelReason: null,
      arrivedAt: null, createdAt: new Date(), patient: {
        id: 2, firstName: 'Ali', lastName: 'Valiyev', middleName: null, phone: '+998900000000', birthDate: null,
      }, doctor: { id: 3, fullName: 'Doctor', specialty: null, color: null }, chair: null, visit: null,
    }));
    const audit = vi.fn().mockResolvedValue({});
    const tx = { appointment: { create, findFirst: vi.fn().mockResolvedValue(null) }, auditLog: { create: audit } };
    const prisma = {
      patient: { findUnique: vi.fn().mockResolvedValue({ isArchived: false }) },
      user: { findUnique: vi.fn().mockResolvedValue({ isActive: true, roles: [Role.DOCTOR] }) },
      doctorSchedule: { findUnique: vi.fn().mockResolvedValue({
        weekday: tashkentWeekdayAndMinute(startAt).weekday, startMinute: 540, endMinute: 1080,
      }) },
      $transaction: vi.fn().mockImplementation((callback) => callback(tx)),
    };
    const service = new AppointmentsService(prisma as unknown as PrismaService);
    const result = await service.create({ patientId: 2, doctorId: 3,
      startAt: startAt.toISOString(), endAt: endAt.toISOString() }, receptionist);
    expect(result.id).toBe(10);
    expect(result.patient.fullName).toBe('Valiyev Ali');
    expect(create).toHaveBeenCalledOnce();
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ entity: 'Appointment', action: 'CREATE', entityId: 10 }),
    }));
  });

  it('yakunlangan qabul statusini o‘zgartirishda DB ga yozmaydi', async () => {
    const update = vi.fn();
    const service = new AppointmentsService({
      appointment: { findUnique: vi.fn().mockResolvedValue({
        id: 4, status: AppointmentStatus.COMPLETED, startAt: new Date(), doctorId: 3,
      }), update },
    } as unknown as PrismaService);
    await expect(service.changeStatus(4, { status: AppointmentStatus.ARRIVED }, receptionist))
      .rejects.toThrow(UnprocessableEntityException);
    expect(update).not.toHaveBeenCalled();
  });
});
