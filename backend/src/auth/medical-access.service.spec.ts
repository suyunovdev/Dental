import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { Role } from '../generated/prisma/client.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { MedicalAccessService } from './medical-access.service.js';

describe('MedicalAccessService', () => {
  const findAppointment = vi.fn();
  const findVisit = vi.fn();
  const service = new MedicalAccessService({
    appointment: { findFirst: findAppointment },
    visit: { findFirst: findVisit },
  } as unknown as PrismaService);
  const user = (roles: Role[]): CurrentUserPayload => ({
    id: 7, fullName: 'Test', username: 'test', roles, isActive: true, mustChangePassword: false,
  });

  beforeEach(() => { vi.clearAllMocks(); });

  it('ADMIN har qanday kartani ko‘radi', async () => {
    await expect(service.assertCanView(user([Role.ADMIN]), 5)).resolves.toBeUndefined();
    expect(findAppointment).not.toHaveBeenCalled();
  });

  it('shifokor o‘z qabuli bor bemorni ko‘radi', async () => {
    findAppointment.mockResolvedValueOnce({ id: 1 });
    findVisit.mockResolvedValueOnce(null);
    await expect(service.assertCanView(user([Role.DOCTOR]), 5)).resolves.toBeUndefined();
  });

  it('shifokor o‘z tashrifi bor bemorni ko‘radi', async () => {
    findAppointment.mockResolvedValueOnce(null);
    findVisit.mockResolvedValueOnce({ id: 2 });
    await expect(service.assertCanView(user([Role.DOCTOR]), 5)).resolves.toBeUndefined();
    expect(findAppointment).toHaveBeenCalledWith({ where: { patientId: 5, doctorId: 7 }, select: { id: true } });
  });

  it('boshqa shifokor bemorini rad etadi', async () => {
    findAppointment.mockResolvedValueOnce(null);
    findVisit.mockResolvedValueOnce(null);
    await expect(service.assertCanView(user([Role.DOCTOR]), 5)).rejects.toThrow(ForbiddenException);
  });

  it('kassir tibbiy kartani ko‘ra olmaydi', async () => {
    await expect(service.assertCanView(user([Role.CASHIER]), 5)).rejects.toThrow(ForbiddenException);
  });
});
