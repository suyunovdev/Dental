import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AppException, ErrorCode } from '../common/errors.js';
import type { CreateChairDto, UpdateChairDto } from './dto/chair.dto.js';

const select = { id: true, name: true, isActive: true } as const;

/** api.md 4.3 — kreslolar: nomi unique, o'chirilmaydi (isActive) */
@Injectable()
export class ChairsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll() {
    return this.prisma.chair.findMany({ orderBy: [{ isActive: 'desc' }, { name: 'asc' }], select });
  }

  private async assertNameFree(name: string, exceptId?: number) {
    const taken = await this.prisma.chair.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId && { id: { not: exceptId } }) },
    });
    if (taken) throw new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, 'Bunday nomli kreslo bor');
  }

  async create(dto: CreateChairDto, actorId: number, ip?: string) {
    const name = dto.name.trim();
    await this.assertNameFree(name);
    const chair = await this.prisma.chair.create({ data: { name }, select });
    await this.audit.log({ actorId, action: 'CREATE', entity: 'Chair', entityId: chair.id, summary: `Kreslo qo'shildi: ${name}`, ip });
    return chair;
  }

  async update(id: number, dto: UpdateChairDto, actorId: number, ip?: string) {
    const before = await this.prisma.chair.findUnique({ where: { id }, select });
    if (!before) throw new AppException(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Kreslo topilmadi');
    const name = dto.name?.trim();
    if (name && name !== before.name) await this.assertNameFree(name, id);
    const chair = await this.prisma.chair.update({
      where: { id },
      data: { ...(name && { name }), ...(dto.isActive !== undefined && { isActive: dto.isActive }) },
      select,
    });
    await this.audit.log({
      actorId,
      action: 'UPDATE',
      entity: 'Chair',
      entityId: id,
      summary: `Kreslo yangilandi: ${chair.name}`,
      before: before as unknown as Record<string, unknown>,
      after: chair as unknown as Record<string, unknown>,
      ip,
    });
    return chair;
  }
}
