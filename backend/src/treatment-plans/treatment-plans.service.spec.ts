import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { CatalogService } from '../catalog/catalog.service.js';
import type { MedicalAccessService } from '../auth/medical-access.service.js';
import type { AuditService } from '../audit/audit.service.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../common/errors.js';
import { Role } from '../generated/prisma/client.js';
import { TreatmentPlansService, toPlanDto } from './treatment-plans.service.js';

const user = (roles: Role[], id = 7): CurrentUserPayload => ({
  id,
  fullName: 'U',
  username: 'u',
  roles,
  isActive: true,
  mustChangePassword: false,
});
const item = (over: Record<string, unknown> = {}) => ({
  id: 1,
  planId: 5,
  serviceId: 2,
  serviceName: 'Plomba',
  toothNumber: 36,
  stage: 1,
  quantity: 1,
  unitPrice: 300000,
  status: 'PLANNED',
  visitId: null,
  note: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...over,
});
const plan = (over: Record<string, unknown> = {}) => ({
  id: 5,
  patientId: 3,
  doctorId: 7,
  title: 'Reja',
  status: 'ACTIVE',
  note: null,
  createdAt: new Date('2026-12-02T10:00:00Z'),
  updatedAt: new Date(),
  doctor: { id: 7, fullName: 'Dr', specialty: null, color: null },
  items: [item()],
  ...over,
});

describe('TreatmentPlansService (T-39)', () => {
  const tx = {
    treatmentPlan: { create: vi.fn(), update: vi.fn() },
    treatmentPlanItem: { create: vi.fn(), update: vi.fn() },
  };
  const prisma = {
    treatmentPlan: { findUnique: vi.fn(), findMany: vi.fn() },
    visit: { findUnique: vi.fn() },
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const catalog = { getActiveService: vi.fn() };
  const access = { assertCanView: vi.fn() };
  const audit = { log: vi.fn() };
  let service: TreatmentPlansService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new TreatmentPlansService(
      prisma as unknown as PrismaService,
      catalog as unknown as CatalogService,
      access as unknown as MedicalAccessService,
      audit as unknown as AuditService,
    );
  });

  it('jami — bekor qilingan bandlarsiz, amount = narx × miqdor', () => {
    const dto = toPlanDto(
      plan({
        items: [
          item({ quantity: 2 }),
          item({ id: 2, unitPrice: 100000 }),
          item({ id: 3, unitPrice: 999999, status: 'CANCELLED' }),
        ],
      }) as never,
    );
    expect(dto.items[0].amount).toBe(600000);
    expect(dto.total).toBe(700000);
  });

  it('yaratish: narx katalogdan nusxalanadi, bosqich va miqdor standart 1', async () => {
    catalog.getActiveService.mockResolvedValue({
      id: 2,
      name: 'Plomba',
      price: 300000,
    });
    tx.treatmentPlan.create.mockResolvedValue({ id: 5, title: 'Reja' });
    prisma.treatmentPlan.findUnique.mockResolvedValue(plan());
    await service.create(
      3,
      { title: ' Reja ', items: [{ serviceId: 2, toothNumber: 36 }] },
      user([Role.DOCTOR]),
    );
    expect(access.assertCanView).toHaveBeenCalledWith(
      expect.objectContaining({ id: 7 }),
      3,
    );
    expect(tx.treatmentPlan.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        title: 'Reja',
        doctorId: 7,
        items: {
          create: [
            expect.objectContaining({
              serviceName: 'Plomba',
              unitPrice: 300000,
              stage: 1,
              quantity: 1,
              toothNumber: 36,
            }),
          ],
        },
      }),
    });
    expect(audit.log).toHaveBeenCalled();
  });

  it("ADMIN rejani ko'radi, lekin tuza olmaydi → 403", async () => {
    await expect(
      service.create(3, { title: 'Reja', items: [] }, user([Role.ADMIN])),
    ).rejects.toMatchObject({ code: ErrorCode.FORBIDDEN });
  });

  it('boshqa shifokorning bemori → 403 (MedicalAccessService)', async () => {
    access.assertCanView.mockRejectedValueOnce(
      Object.assign(new Error('x'), { status: 403 }),
    );
    await expect(
      service.create(3, { title: 'Reja', items: [] }, user([Role.DOCTOR], 99)),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("yopilgan rejani o'zgartirib bo'lmaydi → 422", async () => {
    prisma.treatmentPlan.findUnique.mockResolvedValue(
      plan({ status: 'COMPLETED' }),
    );
    await expect(
      service.update(5, { title: 'Yangi' }, user([Role.DOCTOR])),
    ).rejects.toMatchObject({ code: ErrorCode.INVALID_STATUS_TRANSITION });
    await expect(
      service.addItem(5, { serviceId: 2 }, user([Role.DOCTOR])),
    ).rejects.toMatchObject({ code: ErrorCode.INVALID_STATUS_TRANSITION });
  });

  it("band DONE: tashrif boshqa bemorniki bo'lsa → 400", async () => {
    prisma.treatmentPlan.findUnique.mockResolvedValue(plan());
    prisma.visit.findUnique.mockResolvedValue({ patientId: 4 });
    await expect(
      service.updateItem(
        5,
        1,
        { status: 'DONE', visitId: 10 },
        user([Role.DOCTOR]),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });

  it("bekor qilingan bandni o'zgartirib bo'lmaydi", async () => {
    prisma.treatmentPlan.findUnique.mockResolvedValue(
      plan({ items: [item({ status: 'CANCELLED' })] }),
    );
    await expect(
      service.updateItem(5, 1, { quantity: 2 }, user([Role.DOCTOR])),
    ).rejects.toMatchObject({ code: ErrorCode.INVALID_STATUS_TRANSITION });
  });

  it("noto'g'ri FDI (19) katalogga murojaatsiz rad etiladi", async () => {
    prisma.treatmentPlan.findUnique.mockResolvedValue(plan());
    await expect(
      service.addItem(
        5,
        { serviceId: 2, toothNumber: 19 },
        user([Role.DOCTOR]),
      ),
    ).rejects.toBeDefined();
    expect(catalog.getActiveService).not.toHaveBeenCalled();
  });
});
