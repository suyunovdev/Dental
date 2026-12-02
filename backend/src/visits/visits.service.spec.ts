import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AppointmentsService } from '../appointments/appointments.service.js';
import type { CatalogService } from '../catalog/catalog.service.js';
import type { MedicalAccessService } from '../auth/medical-access.service.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../common/errors.js';
import { Role } from '../generated/prisma/client.js';
import { VisitsService } from './visits.service.js';

const doctor = (id: number): CurrentUserPayload => ({
  id, fullName: 'Dr', username: 'd', roles: [Role.DOCTOR], isActive: true, mustChangePassword: false,
});
const visitRow = (over: Record<string, unknown> = {}) => ({
  id: 10, appointmentId: 5, patientId: 3, doctorId: 7, status: 'OPEN', complaint: null, diagnosis: null, note: null,
  startedAt: new Date('2026-12-02T05:00:00Z'), completedAt: null, subtotal: 0, discountAmount: 0, discountReason: null,
  total: 0, doctorSharePercent: null,
  patient: { id: 3, firstName: 'Ali', lastName: 'Valiyev', middleName: null, phone: '+998901234567', birthDate: null, allergies: 'Lidokain' },
  doctor: { id: 7, fullName: 'Dr. Jasur', specialty: null, color: null, sharePercent: 40 },
  services: [], ...over,
});

describe('VisitsService (T-38)', () => {
  const tx = {
    visit: { create: vi.fn(), update: vi.fn(), findUniqueOrThrow: vi.fn() },
    visitService: { create: vi.fn(), delete: vi.fn(), aggregate: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  const prisma = {
    visit: { findUnique: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    appointment: { findUnique: vi.fn() },
    visitService: { findFirst: vi.fn() },
    auditLog: { create: vi.fn() },
    $transaction: vi.fn(async (arg: unknown) => (typeof arg === 'function' ? (arg as (t: typeof tx) => unknown)(tx) : Promise.all(arg as unknown[]))),
  };
  const appointments = { markInProgress: vi.fn(), markCompleted: vi.fn() };
  const catalog = { getActiveService: vi.fn() };
  const access = { assertCanView: vi.fn() };
  let service: VisitsService;

  beforeEach(() => {
    vi.clearAllMocks();
    tx.visitService.aggregate.mockResolvedValue({ _sum: { amount: 0 } });
    tx.visit.findUniqueOrThrow.mockResolvedValue({ discountAmount: 0 });
    service = new VisitsService(
      prisma as unknown as PrismaService,
      appointments as unknown as AppointmentsService,
      catalog as unknown as CatalogService,
      access as unknown as MedicalAccessService,
    );
  });

  it("boshqa shifokorning qabulida tashrif boshlab bo'lmaydi", async () => {
    prisma.appointment.findUnique.mockResolvedValue({ id: 5, doctorId: 8, patientId: 3, visit: null });
    await expect(service.start(5, doctor(7))).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
  });

  it('ikkinchi marta boshlash → 409', async () => {
    prisma.appointment.findUnique.mockResolvedValue({ id: 5, doctorId: 7, patientId: 3, visit: { id: 10 } });
    await expect(service.start(5, doctor(7))).rejects.toMatchObject({ code: ErrorCode.CONFLICT });
  });

  it('boshlash: qabul IN_PROGRESS (tranzaksiyada) va tashrif yaratiladi', async () => {
    prisma.appointment.findUnique.mockResolvedValue({ id: 5, doctorId: 7, patientId: 3, visit: null });
    tx.visit.create.mockResolvedValue({ id: 10 });
    prisma.visit.findUnique.mockResolvedValue(visitRow());
    const v = await service.start(5, doctor(7));
    expect(appointments.markInProgress).toHaveBeenCalledWith(5, tx);
    expect(v).toMatchObject({ id: 10, status: 'OPEN', patient: { fullName: 'Valiyev Ali', allergies: 'Lidokain' } });
  });

  it('xizmat narxi katalogdan nusxalanadi: amount = narx × miqdor', async () => {
    prisma.visit.findUnique.mockResolvedValue(visitRow());
    catalog.getActiveService.mockResolvedValue({ id: 2, name: 'Plomba', price: 350000, durationMin: 45 });
    tx.visitService.create.mockResolvedValue({ id: 1 });
    await service.addService(10, { serviceId: 2, toothNumber: 36, quantity: 2 }, doctor(7));
    expect(tx.visitService.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ serviceName: 'Plomba', unitPrice: 350000, amount: 700000, toothNumber: 36, quantity: 2 }),
    });
  });

  it("noto'g'ri FDI raqami (19) rad etiladi", async () => {
    prisma.visit.findUnique.mockResolvedValue(visitRow());
    await expect(service.addService(10, { serviceId: 2, toothNumber: 19 }, doctor(7))).rejects.toBeDefined();
    expect(catalog.getActiveService).not.toHaveBeenCalled();
  });

  it('yakunlangan tashrifni o\'zgartirib bo\'lmaydi → VISIT_NOT_OPEN', async () => {
    prisma.visit.findUnique.mockResolvedValue(visitRow({ status: 'COMPLETED' }));
    await expect(service.update(10, { diagnosis: 'X' }, doctor(7))).rejects.toMatchObject({ code: ErrorCode.VISIT_NOT_OPEN });
    await expect(service.addService(10, { serviceId: 2 }, doctor(7))).rejects.toMatchObject({ code: ErrorCode.VISIT_NOT_OPEN });
  });

  it("boshqa shifokor tashrifni o'zgartira olmaydi", async () => {
    prisma.visit.findUnique.mockResolvedValue(visitRow());
    await expect(service.update(10, { diagnosis: 'X' }, doctor(99))).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
  });

  it('tashxissiz yakunlab bo\'lmaydi → DIAGNOSIS_REQUIRED', async () => {
    prisma.visit.findUnique.mockResolvedValue(visitRow({ diagnosis: '  ' }));
    await expect(service.complete(10, doctor(7))).rejects.toMatchObject({ code: ErrorCode.DIAGNOSIS_REQUIRED });
  });

  it("yakunlash: summa qayta hisoblanadi, shifokor ulushi nusxalanadi, qabul COMPLETED", async () => {
    prisma.visit.findUnique.mockResolvedValue(visitRow({ diagnosis: 'Karies' }));
    tx.visitService.aggregate.mockResolvedValue({ _sum: { amount: 700000 } });
    await service.complete(10, doctor(7));
    expect(tx.visit.update).toHaveBeenCalledWith({ where: { id: 10 }, data: { subtotal: 700000, total: 700000 } });
    expect(tx.visit.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: expect.objectContaining({ status: 'COMPLETED', doctorSharePercent: 40 }),
    });
    expect(appointments.markCompleted).toHaveBeenCalledWith(5, tx);
  });
});
