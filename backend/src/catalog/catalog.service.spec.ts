import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { ErrorCode } from '../common/errors.js';
import { CatalogService } from './catalog.service.js';

const row = (over: Record<string, unknown> = {}) => ({
  id: 2, categoryId: 1, code: 'T-02', name: 'Plomba', price: 350000, durationMin: 45, isActive: true,
  createdAt: new Date(), updatedAt: new Date(), category: { name: 'Terapiya', isActive: true }, ...over,
});

describe('CatalogService (T-19)', () => {
  const prisma = {
    serviceCategory: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), aggregate: vi.fn() },
    service: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  };
  const audit = { log: vi.fn() };
  let service: CatalogService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.service.findFirst.mockResolvedValue(null);
    prisma.serviceCategory.findFirst.mockResolvedValue(null);
    prisma.serviceCategory.findUnique.mockResolvedValue({ id: 1, isActive: true });
    service = new CatalogService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  });

  it('standart ro\'yxat: faqat faol xizmat va faol toifa; includeInactive — filtrsiz', async () => {
    prisma.service.findMany.mockResolvedValue([row()]);
    const res = await service.services({});
    expect(prisma.service.findMany.mock.calls[0][0].where).toEqual({ isActive: true, category: { isActive: true } });
    expect(res[0]).toEqual(expect.objectContaining({ categoryName: 'Terapiya', price: 350000 }));
    expect(res[0]).not.toHaveProperty('category');
    await service.services({ includeInactive: true, categoryId: 4 });
    expect(prisma.service.findMany.mock.calls[1][0].where).toEqual({ categoryId: 4 });
  });

  it('narx o\'zgarishi auditda eski va yangi qiymat bilan', async () => {
    prisma.service.findUnique.mockResolvedValue(row());
    prisma.service.update.mockResolvedValue(row({ price: 375000 }));
    await service.updateService(2, { price: 375000 }, 1);
    const log = audit.log.mock.calls[0][0];
    expect(log.summary).toContain('350000 → 375000');
    expect(log.before.price).toBe(350000);
    expect(log.after.price).toBe(375000);
  });

  it('bir toifada takroriy nom → CONFLICT', async () => {
    prisma.service.findFirst.mockResolvedValueOnce({ id: 9 });
    await expect(service.createService({ categoryId: 1, name: 'plomba', price: 1 }, 1)).rejects.toMatchObject({
      code: ErrorCode.CONFLICT,
      message: 'Bu toifada shunday nomli xizmat bor',
    });
  });

  it('band kod → CONFLICT "Bu kod band"', async () => {
    prisma.service.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 9 });
    await expect(
      service.createService({ categoryId: 1, name: 'Yangi', price: 1, code: 't-01' }, 1),
    ).rejects.toMatchObject({ code: ErrorCode.CONFLICT, message: 'Bu kod band' });
  });

  it('getActiveService: nofaol xizmat yoki nofaol toifa → 422, yo\'q → 404', async () => {
    prisma.service.findUnique.mockResolvedValueOnce(row({ isActive: false }));
    await expect(service.getActiveService(2)).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
    prisma.service.findUnique.mockResolvedValueOnce(row({ category: { name: 'X', isActive: false } }));
    await expect(service.getActiveService(2)).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
    prisma.service.findUnique.mockResolvedValueOnce(null);
    await expect(service.getActiveService(99)).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });
    prisma.service.findUnique.mockResolvedValueOnce(row());
    await expect(service.getActiveService(2)).resolves.toEqual({ id: 2, name: 'Plomba', price: 350000, durationMin: 45 });
  });

  it('takroriy toifa nomi → CONFLICT', async () => {
    prisma.serviceCategory.findFirst.mockResolvedValueOnce({ id: 1 });
    await expect(service.createCategory({ name: 'terapiya' }, 1)).rejects.toMatchObject({ code: ErrorCode.CONFLICT });
  });
});
