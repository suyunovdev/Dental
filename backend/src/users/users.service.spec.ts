import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ErrorCode } from '../common/errors.js';
import { UsersService } from './users.service.js';
import type { AuditService } from '../audit/audit.service.js';

describe('UsersService', () => {
  const findMany = vi.fn();
  const findUnique = vi.fn();
  const prisma = {
    user: {
      findMany,
      findUnique,
    },
  };
  let service: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new UsersService(
      prisma as unknown as PrismaService,
      {} as AuditService,
    );
  });

  it('password hashni xodimlar ro\'yxatidan chiqaradi', async () => {
    findMany.mockResolvedValue([
      {
        id: 1,
        fullName: 'Ali Valiyev',
        passwordHash: 'secret-hash',
      },
    ]);

    await expect(service.findAll()).resolves.toEqual([
      {
        id: 1,
        fullName: 'Ali Valiyev',
      },
    ]);
  });

  it('topilmagan xodim uchun standart NOT_FOUND xatosini beradi', async () => {
    findUnique.mockResolvedValue(null);

    await expect(service.findOne(404)).rejects.toMatchObject({
      code: ErrorCode.NOT_FOUND,
      message: 'Xodim topilmadi',
    });
  });
});
