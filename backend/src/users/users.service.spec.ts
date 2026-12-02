import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { ErrorCode } from '../common/errors.js';
import { Role } from '../generated/prisma/client.js';
import { UsersService } from './users.service.js';

const user = (over: Record<string, unknown> = {}) => ({
  id: 5,
  fullName: 'Ali Valiyev',
  username: 'ali',
  passwordHash: 'secret-hash',
  phone: null,
  roles: [Role.ADMIN],
  isActive: true,
  mustChangePassword: false,
  specialty: null,
  color: null,
  sharePercent: null,
  ...over,
});

describe('UsersService (api.md 4.2)', () => {
  const prisma = {
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    refreshToken: { updateMany: vi.fn() },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const audit = { log: vi.fn() };
  let service: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.$transaction.mockImplementation((ops: Promise<unknown>[]) => Promise.all(ops));
    service = new UsersService(prisma as unknown as PrismaService, audit as unknown as AuditService);
  });

  it("Paginated qaytaradi va passwordHash'ni yashiradi", async () => {
    prisma.user.findMany.mockResolvedValue([user()]);
    prisma.user.count.mockResolvedValue(21);
    const res = await service.findAll({ page: 2, pageSize: 20, role: Role.DOCTOR } as never);
    expect(res).toMatchObject({ total: 21, page: 2, pageSize: 20 });
    expect(res.items[0]).not.toHaveProperty('passwordHash');
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 20, take: 20, where: { roles: { has: Role.DOCTOR } } }),
    );
  });

  it('band login → 409 CONFLICT "Bu login band"', async () => {
    prisma.user.findUnique.mockResolvedValue(user());
    await expect(
      service.create({ fullName: 'X', username: 'ALI', password: '12345678', roles: [Role.CASHIER] }, 1),
    ).rejects.toMatchObject({ code: ErrorCode.CONFLICT, message: 'Bu login band' });
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { username: 'ali' } });
  });

  it("shifokor bo'lmasa rang va ulush saqlanmaydi", async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockImplementation(({ data }) => Promise.resolve(user({ ...data, id: 9 })));
    await service.create(
      { fullName: 'Kassir', username: 'k1', password: '12345678', roles: [Role.CASHIER], color: '#000000', sharePercent: 30 },
      1,
    );
    expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({
      color: null,
      sharePercent: null,
      mustChangePassword: true,
    });
  });

  it("o'zini bloklab bo'lmaydi", async () => {
    await expect(service.block(1, 1)).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });

  it("oxirgi faol ADMIN'ni bloklab bo'lmaydi → LAST_ADMIN", async () => {
    prisma.user.findUnique.mockResolvedValue(user());
    prisma.user.count.mockResolvedValue(0);
    await expect(service.block(5, 1)).rejects.toMatchObject({ code: ErrorCode.LAST_ADMIN });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('bloklashda hamma refresh tokenlar bekor qilinadi', async () => {
    prisma.user.findUnique.mockResolvedValue(user({ roles: [Role.CASHIER] }));
    prisma.user.update.mockResolvedValue(user({ roles: [Role.CASHIER], isActive: false }));
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 2 });
    const res = await service.block(5, 1);
    expect(res.isActive).toBe(false);
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 5, revokedAt: null } }),
    );
  });

  it("oxirgi ADMIN'dan ADMIN rolini olib bo'lmaydi", async () => {
    prisma.user.findUnique.mockResolvedValue(user());
    prisma.user.count.mockResolvedValue(0);
    await expect(service.update(5, { roles: [Role.DOCTOR] }, 1)).rejects.toMatchObject({
      code: ErrorCode.LAST_ADMIN,
    });
  });

  it('topilmagan xodim → NOT_FOUND', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.findOne(404)).rejects.toMatchObject({ code: ErrorCode.NOT_FOUND });
  });
});
