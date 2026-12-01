import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { Role, ToothStatus, VisitStatus } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { MedicalAccessService } from '../auth/medical-access.service.js';
import { DentalChartService } from './dental-chart.service.js';

const doctor = { id: 7, username: 'doctor', fullName: 'Doctor', roles: [Role.DOCTOR],
  isActive: true, mustChangePassword: false };
const at = new Date('2026-12-01T06:00:00Z');
const record = { id: 10, patientId: 3, toothNumber: 11, status: ToothStatus.CARIES,
  note: null, visitId: 5, doctorId: 7, doctor: { id: 7, fullName: 'Doctor', specialty: null, color: null }, createdAt: at };

function setup(visit: { patientId: number; doctorId: number; status: VisitStatus } =
  { patientId: 3, doctorId: 7, status: VisitStatus.OPEN }) {
  const findMany = vi.fn().mockResolvedValue([record]);
  const findUnique = vi.fn().mockResolvedValue(visit);
  const audit = vi.fn().mockResolvedValue({});
  const create = vi.fn().mockResolvedValue(record);
  const tx = { toothRecord: { create }, auditLog: { create: audit } };
  const prisma = { toothRecord: { findMany }, visit: { findUnique },
    $transaction: vi.fn().mockImplementation((callback) => callback(tx)) };
  const access = { assertCanView: vi.fn().mockResolvedValue(undefined) };
  return { service: new DentalChartService(prisma as unknown as PrismaService,
    access as unknown as MedicalAccessService), findMany, findUnique, audit, create, access };
}

describe('DentalChartService', () => {
  it('joriy holat oxirgi yozuvni toothNumber bo‘yicha distinct oladi', async () => {
    const { service, findMany, access } = setup();
    expect(await service.current(3, doctor)).toEqual([{
      toothNumber: 11, status: ToothStatus.CARIES, note: null,
      updatedAt: at.toISOString(), doctor: record.doctor,
    }]);
    expect(access.assertCanView).toHaveBeenCalledWith(doctor, 3);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { patientId: 3 }, distinct: ['toothNumber'],
      orderBy: [{ toothNumber: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
    }));
  });

  it('tarix yangisi birinchi va tibbiy ruxsat bilan o‘qiladi', async () => {
    const { service, findMany, access } = setup();
    expect((await service.history(3, 11, doctor))[0]?.id).toBe(10);
    expect(access.assertCanView).toHaveBeenCalledWith(doctor, 3);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { patientId: 3, toothNumber: 11 } }));
  });

  it('noto‘g‘ri FDI raqami 400', async () => {
    const { service } = setup();
    await expect(service.create(3, { toothNumber: 19, status: ToothStatus.CARIES, visitId: 5 }, doctor))
      .rejects.toThrow(BadRequestException);
  });

  it('yopiq tashrifga yozish 422', async () => {
    const { service } = setup({ patientId: 3, doctorId: 7, status: VisitStatus.COMPLETED });
    await expect(service.create(3, { toothNumber: 11, status: ToothStatus.CARIES, visitId: 5 }, doctor))
      .rejects.toThrow(UnprocessableEntityException);
  });

  it('boshqa shifokorning ochiq tashrifiga yozish 403', async () => {
    const { service } = setup({ patientId: 3, doctorId: 8, status: VisitStatus.OPEN });
    await expect(service.create(3, { toothNumber: 11, status: ToothStatus.CARIES, visitId: 5 }, doctor))
      .rejects.toThrow(ForbiddenException);
  });

  it('har yozuv va auditi bitta tranzaksiyada saqlanadi', async () => {
    const { service, create, audit } = setup();
    const result = await service.create(3, { toothNumber: 11, status: ToothStatus.CARIES, visitId: 5 }, doctor);
    expect(result.id).toBe(10);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ doctorId: 7 }) }));
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      actorId: 7, entity: 'ToothRecord', entityId: 10,
    }) }));
  });
});
