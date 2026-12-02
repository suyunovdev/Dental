import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AppException, ErrorCode } from '../common/errors.js';
import type { Prisma } from '../generated/prisma/client.js';
import type {
  ActiveService,
  CreateCategoryDto,
  CreateServiceDto,
  ServiceQueryDto,
  UpdateCategoryDto,
  UpdateServiceDto,
} from './dto/catalog.dto.js';

const categorySelect = { id: true, name: true, sortOrder: true, isActive: true } as const;
const serviceInclude = { category: { select: { name: true } } } as const;

type ServiceRow = Prisma.ServiceGetPayload<{ include: typeof serviceInclude }>;
const toItem = ({ category, createdAt: _c, updatedAt: _u, ...s }: ServiceRow) => ({
  ...s,
  categoryName: category.name,
});

const conflict = (message: string) => new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, message);
const notFound = (message: string) => new AppException(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, message);

/** api.md 4.5 — preyskurant. Hech narsa o'chirilmaydi: isActive = false */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  categories() {
    return this.prisma.serviceCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      select: categorySelect,
    });
  }

  private async assertCategoryNameFree(name: string, exceptId?: number) {
    const taken = await this.prisma.serviceCategory.findFirst({
      where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId && { id: { not: exceptId } }) },
    });
    if (taken) throw conflict('Bunday toifa bor');
  }

  async createCategory(dto: CreateCategoryDto, actorId: number, ip?: string) {
    const name = dto.name.trim();
    await this.assertCategoryNameFree(name);
    const last = await this.prisma.serviceCategory.aggregate({ _max: { sortOrder: true } });
    const category = await this.prisma.serviceCategory.create({
      data: { name, sortOrder: dto.sortOrder ?? (last._max.sortOrder ?? 0) + 1 },
      select: categorySelect,
    });
    await this.audit.log({ actorId, action: 'CREATE', entity: 'ServiceCategory', entityId: category.id, summary: `Toifa: ${name}`, ip });
    return category;
  }

  async updateCategory(id: number, dto: UpdateCategoryDto, actorId: number, ip?: string) {
    const before = await this.prisma.serviceCategory.findUnique({ where: { id }, select: categorySelect });
    if (!before) throw notFound('Toifa topilmadi');
    const name = dto.name?.trim();
    if (name && name !== before.name) await this.assertCategoryNameFree(name, id);
    const category = await this.prisma.serviceCategory.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
      select: categorySelect,
    });
    await this.audit.log({
      actorId,
      action: 'UPDATE',
      entity: 'ServiceCategory',
      entityId: id,
      summary: `Toifa yangilandi: ${category.name}`,
      before: before as unknown as Record<string, unknown>,
      after: category as unknown as Record<string, unknown>,
      ip,
    });
    return category;
  }

  /** Standart: faqat faol xizmatlar va faol toifalardagilar; includeInactive — hammasi */
  async services(query: ServiceQueryDto) {
    const search = query.search?.trim();
    const rows = await this.prisma.service.findMany({
      where: {
        ...(query.categoryId !== undefined && { categoryId: query.categoryId }),
        ...(!query.includeInactive && { isActive: true, category: { isActive: true } }),
        ...(search && {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } },
          ],
        }),
      },
      include: serviceInclude,
      orderBy: [{ category: { sortOrder: 'asc' } }, { code: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toItem);
  }

  private async assertServiceFree(categoryId: number, name: string, code: string | null | undefined, exceptId?: number) {
    const not = exceptId ? { id: { not: exceptId } } : {};
    const sameName = await this.prisma.service.findFirst({
      where: { categoryId, name: { equals: name, mode: 'insensitive' }, ...not },
    });
    if (sameName) throw conflict('Bu toifada shunday nomli xizmat bor');
    if (code) {
      const sameCode = await this.prisma.service.findFirst({
        where: { code: { equals: code, mode: 'insensitive' }, ...not },
      });
      if (sameCode) throw conflict('Bu kod band');
    }
  }

  private async assertCategory(categoryId: number) {
    const category = await this.prisma.serviceCategory.findUnique({ where: { id: categoryId } });
    if (!category) throw notFound('Toifa topilmadi');
  }

  async createService(dto: CreateServiceDto, actorId: number, ip?: string) {
    const name = dto.name.trim();
    const code = dto.code?.trim() || null;
    await this.assertCategory(dto.categoryId);
    await this.assertServiceFree(dto.categoryId, name, code);
    const row = await this.prisma.service.create({
      data: { categoryId: dto.categoryId, name, code, price: dto.price, durationMin: dto.durationMin ?? 30 },
      include: serviceInclude,
    });
    await this.audit.log({
      actorId,
      action: 'CREATE',
      entity: 'Service',
      entityId: row.id,
      summary: `Xizmat: ${name}, narx ${row.price}`,
      after: { name, price: row.price, durationMin: row.durationMin, code },
      ip,
    });
    return toItem(row);
  }

  async updateService(id: number, dto: UpdateServiceDto, actorId: number, ip?: string) {
    const before = await this.prisma.service.findUnique({ where: { id } });
    if (!before) throw notFound('Xizmat topilmadi');
    const categoryId = dto.categoryId ?? before.categoryId;
    const name = dto.name?.trim() ?? before.name;
    const code = dto.code === undefined ? before.code : dto.code?.trim() || null;
    if (dto.categoryId !== undefined) await this.assertCategory(categoryId);
    await this.assertServiceFree(categoryId, name, code, id);
    const row = await this.prisma.service.update({
      where: { id },
      data: {
        categoryId,
        name,
        code,
        ...(dto.price !== undefined && { price: dto.price }),
        ...(dto.durationMin !== undefined && { durationMin: dto.durationMin }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
      include: serviceInclude,
    });
    const priceChanged = before.price !== row.price;
    await this.audit.log({
      actorId,
      action: 'UPDATE',
      entity: 'Service',
      entityId: id,
      summary: priceChanged
        ? `Narx o'zgardi: ${row.name} — ${before.price} → ${row.price}`
        : `Xizmat yangilandi: ${row.name}`,
      before: { name: before.name, price: before.price, durationMin: before.durationMin, code: before.code, isActive: before.isActive },
      after: { name: row.name, price: row.price, durationMin: row.durationMin, code: row.code, isActive: row.isActive },
      ip,
    });
    return toItem(row);
  }

  /** T-38/T-39: tashrif va rejaga faqat faol xizmat qo'shiladi; narx shu yerdan nusxalanadi */
  async getActiveService(id: number): Promise<ActiveService> {
    const row = await this.prisma.service.findUnique({ where: { id }, include: { category: true } });
    if (!row) throw notFound('Xizmat topilmadi');
    if (!row.isActive || !row.category.isActive) {
      throw new AppException(ErrorCode.VALIDATION_ERROR, HttpStatus.UNPROCESSABLE_ENTITY, `Xizmat nofaol: ${row.name}`);
    }
    return { id: row.id, name: row.name, price: row.price, durationMin: row.durationMin };
  }
}
