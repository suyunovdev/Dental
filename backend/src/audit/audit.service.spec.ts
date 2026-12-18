import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuditService } from './audit.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { AuditLogQueryDto } from './dto/audit-log.dto.js';

describe('AuditService', () => {
  let prisma: {
    auditLog: {
      create: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
  };
  let service: AuditService;

  beforeEach(() => {
    prisma = {
      auditLog: {
        create: vi.fn().mockResolvedValue({ id: 1 }),
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
      },
    };
    service = new AuditService(prisma as unknown as PrismaService);
  });

  it('log() maxfiy maydonlarni (password, hash, token, secret) tozalaydi va tx orqali yozadi', async () => {
    const txCreate = vi.fn().mockResolvedValue({ id: 2 });
    const mockTx = {
      auditLog: { create: txCreate },
    } as unknown as Prisma.TransactionClient;

    await service.log(
      {
        actorId: 1,
        action: 'UPDATE',
        entity: 'User',
        entityId: 5,
        before: { username: 'ali', passwordHash: '$2b$12$secret' },
        after: { username: 'ali', nested: { refreshToken: 'tok123' } },
        ip: '127.0.0.1',
      },
      mockTx,
    );

    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    expect(txCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: 1,
        action: 'UPDATE',
        entity: 'User',
        entityId: 5,
        before: { username: 'ali', passwordHash: '[REDACTED]' },
        after: { username: 'ali', nested: { refreshToken: '[REDACTED]' } },
        ip: '127.0.0.1',
      }),
    });
  });

  it('findAll() entity, entityId, actorId va Toshkent sana oralig\'i bilan eng yangisini birinchi qaytaradi', async () => {
    const now = new Date('2026-12-04T10:00:00.000Z');
    prisma.auditLog.findMany.mockResolvedValue([
      {
        id: 10,
        actorId: 1,
        actor: { id: 1, fullName: 'Adminbek' },
        action: 'UPDATE',
        entity: 'Patient',
        entityId: 42,
        summary: "Telefon o'zgardi",
        before: { phone: '+998901111111' },
        after: { phone: '+998902222222' },
        ip: '127.0.0.1',
        createdAt: now,
      },
    ]);
    prisma.auditLog.count.mockResolvedValue(1);

    const query = new AuditLogQueryDto();
    query.entity = 'Patient';
    query.entityId = 42;
    query.actorId = 1;
    query.from = '2026-12-01';
    query.to = '2026-12-04';
    query.page = 1;
    query.pageSize = 20;

    const result = await service.findAll(query);

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
      where: {
        entity: 'Patient',
        entityId: 42,
        actorId: 1,
        createdAt: {
          gte: new Date('2026-11-30T19:00:00.000Z'),
          lt: new Date('2026-12-04T19:00:00.000Z'),
        },
      },
      include: { actor: { select: { id: true, fullName: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 0,
      take: 20,
    });
    expect(result).toEqual({
      items: [
        {
          id: 10,
          actor: { id: 1, fullName: 'Adminbek' },
          action: 'UPDATE',
          entity: 'Patient',
          entityId: 42,
          summary: "Telefon o'zgardi",
          before: { phone: '+998901111111' },
          after: { phone: '+998902222222' },
          ip: '127.0.0.1',
          createdAt: '2026-12-04T10:00:00.000Z',
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });
  });

  it('findAll() o\'qishda ham eski yozuvlardagi maxfiy maydonlarni (ichki obyektlar bilan) yashiradi', async () => {
    const now = new Date('2026-12-04T10:00:00.000Z');
    prisma.auditLog.findMany.mockResolvedValue([
      {
        id: 11,
        actorId: 1,
        actor: { id: 1, fullName: 'Adminbek' },
        action: 'UPDATE',
        entity: 'User',
        entityId: 2,
        summary: 'Eski yozuv',
        before: { username: 'doc', passwordHash: 'legacy_hash', meta: { apiSecret: 's1' } },
        after: { username: 'doc', items: [{ accessToken: 'jwt_tok' }] },
        ip: '127.0.0.1',
        createdAt: now,
      },
    ]);
    prisma.auditLog.count.mockResolvedValue(1);

    const query = new AuditLogQueryDto();
    query.page = 1;
    query.pageSize = 200; // Servis ichida ham 100 bilan cheklanishi kerak

    const result = await service.findAll(query);

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 100 }),
    );
    expect(result.items[0].before).toEqual({
      username: 'doc',
      passwordHash: '[REDACTED]',
      meta: { apiSecret: '[REDACTED]' },
    });
    expect(result.items[0].after).toEqual({
      username: 'doc',
      items: [{ accessToken: '[REDACTED]' }],
    });
  });
});
