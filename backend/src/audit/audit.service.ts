import { Injectable } from '@nestjs/common';
import { paginate, type Paginated } from '../common/dto/pagination.dto.js';
import { tashkentDayRange } from '../common/time.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuditLogEntryDto, AuditLogQueryDto } from './dto/audit-log.dto.js';

export interface AuditLogParams {
  actorId?: number | null;
  action: string;
  entity: string;
  entityId?: number | string | null;
  summary?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ip?: string | null;
}

const SENSITIVE_KEY_PATTERN = /password|hash|token|secret/i;

function redactValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactValue);
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        result[key] = '[REDACTED]';
      } else {
        result[key] = redactValue(nested);
      }
    }
    return result;
  }
  return value;
}

/** Parol xeshlari va maxfiy maydonlarni logdan yashirish */
function redactSensitive(obj?: Record<string, unknown> | null): Record<string, unknown> | undefined {
  if (!obj) return undefined;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      result[key] = '[REDACTED]';
    } else {
      result[key] = redactValue(value);
    }
  }
  return result;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(
    params: AuditLogParams,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    const { actorId, action, entity, entityId, summary, before, after, ip } = params;

    const normalizedEntityId =
      typeof entityId === 'number'
        ? entityId
        : typeof entityId === 'string'
          ? Number.parseInt(entityId, 10) || null
          : null;

    await (client as PrismaService).auditLog.create({
      data: {
        actorId: actorId ?? null,
        action,
        entity,
        entityId: normalizedEntityId,
        summary: summary ?? null,
        before: (redactSensitive(before) ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        after: (redactSensitive(after) ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        ip: ip ?? null,
      },
    });
  }

  /** api.md 4.13 — amallar jurnali (ADMIN uchun, yangisi birinchi) */
  async findAll(query: AuditLogQueryDto): Promise<Paginated<AuditLogEntryDto>> {
    const where: Prisma.AuditLogWhereInput = {};

    if (query.entity) {
      where.entity = query.entity;
    }
    if (query.entityId !== undefined) {
      where.entityId = query.entityId;
    }
    if (query.actorId !== undefined) {
      where.actorId = query.actorId;
    }

    if (query.from || query.to) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (query.from) {
        createdAt.gte =
          query.from.length === 10
            ? tashkentDayRange(query.from).from
            : new Date(query.from);
      }
      if (query.to) {
        if (query.to.length === 10) {
          createdAt.lt = tashkentDayRange(query.to).to;
        } else {
          createdAt.lte = new Date(query.to);
        }
      }
      where.createdAt = createdAt;
    }

    const page = Math.max(1, query.page || 1);
    const take = Math.min(Math.max(1, query.take || 20), 100);
    const skip = (page - 1) * take;

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, fullName: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    const items: AuditLogEntryDto[] = rows.map((row) => ({
      id: row.id,
      actor: row.actor ? { id: row.actor.id, fullName: row.actor.fullName } : null,
      action: row.action,
      entity: row.entity,
      entityId: row.entityId,
      summary: row.summary,
      before: row.before === null ? null : redactValue(row.before),
      after: row.after === null ? null : redactValue(row.after),
      ip: row.ip,
      createdAt: row.createdAt.toISOString(),
    }));

    return paginate(items, total, query);
  }
}
