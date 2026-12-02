import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { MedicalAccessService } from '../auth/medical-access.service.js';
import { assertFdiToothNumber } from '../dental-chart/fdi.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import {
  PlanItemStatus,
  PlanStatus,
  Prisma,
  Role,
} from '../generated/prisma/client.js';
import type {
  CreatePlanDto,
  CreatePlanItemDto,
  TreatmentPlanDto,
  UpdatePlanDto,
  UpdatePlanItemDto,
} from './dto/treatment-plan.dto.js';

const include = {
  doctor: {
    select: { id: true, fullName: true, specialty: true, color: true },
  },
  items: { orderBy: [{ stage: 'asc' }, { id: 'asc' }] },
} as const satisfies Prisma.TreatmentPlanInclude;
type PlanRow = Prisma.TreatmentPlanGetPayload<{ include: typeof include }>;

export function toPlanDto(p: PlanRow): TreatmentPlanDto {
  const items = p.items.map((i) => ({
    id: i.id,
    serviceId: i.serviceId,
    serviceName: i.serviceName,
    toothNumber: i.toothNumber,
    stage: i.stage,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    amount: i.unitPrice * i.quantity,
    status: i.status,
    visitId: i.visitId,
    note: i.note,
  }));
  return {
    id: p.id,
    patientId: p.patientId,
    doctor: p.doctor,
    title: p.title,
    status: p.status,
    note: p.note,
    items,
    total: items
      .filter((i) => i.status !== PlanItemStatus.CANCELLED)
      .reduce((s, i) => s + i.amount, 0),
    createdAt: p.createdAt.toISOString(),
  };
}

const closed = () =>
  new AppException(
    ErrorCode.INVALID_STATUS_TRANSITION,
    HttpStatus.UNPROCESSABLE_ENTITY,
    "Reja yopilgan, faqat o'qiladi",
  );
const doctorOnly = () =>
  new AppException(
    ErrorCode.FORBIDDEN,
    HttpStatus.FORBIDDEN,
    "Rejani faqat shifokor tuzadi va o'zgartiradi",
  );

/** api.md 4.9, TZ T-39 — davolash rejasi */
@Injectable()
export class TreatmentPlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly access: MedicalAccessService,
    private readonly audit: AuditService,
  ) {}

  private assertDoctor(user: CurrentUserPayload) {
    if (!user.roles.includes(Role.DOCTOR)) throw doctorOnly();
  }

  private async load(id: number): Promise<PlanRow> {
    const plan = await this.prisma.treatmentPlan.findUnique({
      where: { id },
      include,
    });
    if (!plan)
      throw new AppException(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Reja topilmadi',
      );
    return plan;
  }

  /** O'zgartirish uchun: shifokor, bemorga ruxsati bor, reja ACTIVE */
  private async loadEditable(
    id: number,
    user: CurrentUserPayload,
  ): Promise<PlanRow> {
    this.assertDoctor(user);
    const plan = await this.load(id);
    await this.access.assertCanView(user, plan.patientId);
    if (plan.status !== PlanStatus.ACTIVE) throw closed();
    return plan;
  }

  /** Band ma'lumoti: narx va nom katalogdan nusxalanadi */
  private async itemData(dto: CreatePlanItemDto) {
    if (dto.toothNumber !== undefined) assertFdiToothNumber(dto.toothNumber);
    const service = await this.catalog.getActiveService(dto.serviceId);
    return {
      serviceId: service.id,
      serviceName: service.name,
      unitPrice: service.price,
      toothNumber: dto.toothNumber ?? null,
      stage: dto.stage ?? 1,
      quantity: dto.quantity ?? 1,
      note: dto.note?.trim() || null,
    };
  }

  async list(
    patientId: number,
    user: CurrentUserPayload,
  ): Promise<TreatmentPlanDto[]> {
    await this.access.assertCanView(user, patientId);
    const rows = await this.prisma.treatmentPlan.findMany({
      where: { patientId },
      include,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toPlanDto);
  }

  async findOne(
    id: number,
    user: CurrentUserPayload,
  ): Promise<TreatmentPlanDto> {
    const plan = await this.load(id);
    await this.access.assertCanView(user, plan.patientId);
    return toPlanDto(plan);
  }

  async create(
    patientId: number,
    dto: CreatePlanDto,
    user: CurrentUserPayload,
  ): Promise<TreatmentPlanDto> {
    this.assertDoctor(user);
    await this.access.assertCanView(user, patientId);
    const items: Awaited<ReturnType<TreatmentPlansService['itemData']>>[] = [];
    for (const item of dto.items) items.push(await this.itemData(item));
    const plan = await this.prisma.$transaction(async (tx) => {
      const created = await tx.treatmentPlan.create({
        data: {
          patientId,
          doctorId: user.id,
          title: dto.title.trim(),
          note: dto.note?.trim() || null,
          items: { create: items },
        },
      });
      await this.audit.log(
        {
          actorId: user.id,
          action: 'CREATE',
          entity: 'TreatmentPlan',
          entityId: created.id,
          summary: `${created.title}, ${items.length} band`,
        },
        tx,
      );
      return created;
    });
    return toPlanDto(await this.load(plan.id));
  }

  async update(
    id: number,
    dto: UpdatePlanDto,
    user: CurrentUserPayload,
  ): Promise<TreatmentPlanDto> {
    const before = await this.loadEditable(id, user);
    const data = {
      ...(dto.title !== undefined && { title: dto.title.trim() }),
      ...(dto.note !== undefined && { note: dto.note.trim() || null }),
      ...(dto.status !== undefined && { status: dto.status }),
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.treatmentPlan.update({ where: { id }, data });
      await this.audit.log(
        {
          actorId: user.id,
          action:
            dto.status && dto.status !== before.status
              ? 'STATUS_CHANGE'
              : 'UPDATE',
          entity: 'TreatmentPlan',
          entityId: id,
          before: {
            title: before.title,
            note: before.note,
            status: before.status,
          },
          after: data,
        },
        tx,
      );
    });
    return toPlanDto(await this.load(id));
  }

  async addItem(
    id: number,
    dto: CreatePlanItemDto,
    user: CurrentUserPayload,
  ): Promise<TreatmentPlanDto> {
    await this.loadEditable(id, user);
    const data = await this.itemData(dto);
    await this.prisma.$transaction(async (tx) => {
      const item = await tx.treatmentPlanItem.create({
        data: { ...data, planId: id },
      });
      await this.audit.log(
        {
          actorId: user.id,
          action: 'ADD_ITEM',
          entity: 'TreatmentPlan',
          entityId: id,
          summary: `${data.serviceName}${data.toothNumber ? `, tish ${data.toothNumber}` : ''} × ${data.quantity}`,
          after: {
            itemId: item.id,
            unitPrice: data.unitPrice,
            quantity: data.quantity,
            stage: data.stage,
          },
        },
        tx,
      );
    });
    return toPlanDto(await this.load(id));
  }

  async updateItem(
    id: number,
    itemId: number,
    dto: UpdatePlanItemDto,
    user: CurrentUserPayload,
  ): Promise<TreatmentPlanDto> {
    const plan = await this.loadEditable(id, user);
    const item = plan.items.find((i) => i.id === itemId);
    if (!item)
      throw new AppException(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Reja bandi topilmadi',
      );
    if (item.status === PlanItemStatus.CANCELLED) {
      throw new AppException(
        ErrorCode.INVALID_STATUS_TRANSITION,
        HttpStatus.UNPROCESSABLE_ENTITY,
        "Bekor qilingan bandni o'zgartirib bo'lmaydi",
      );
    }
    if (dto.toothNumber !== undefined) assertFdiToothNumber(dto.toothNumber);
    if (dto.visitId !== undefined) {
      const visit = await this.prisma.visit.findUnique({
        where: { id: dto.visitId },
        select: { patientId: true },
      });
      if (!visit || visit.patientId !== plan.patientId) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          HttpStatus.BAD_REQUEST,
          'Tashrif shu bemorniki emas',
        );
      }
    }
    const data = {
      ...(dto.stage !== undefined && { stage: dto.stage }),
      ...(dto.quantity !== undefined && { quantity: dto.quantity }),
      ...(dto.toothNumber !== undefined && { toothNumber: dto.toothNumber }),
      ...(dto.status !== undefined && { status: dto.status }),
      ...(dto.visitId !== undefined && { visitId: dto.visitId }),
      ...(dto.note !== undefined && { note: dto.note.trim() || null }),
    };
    await this.prisma.$transaction(async (tx) => {
      await tx.treatmentPlanItem.update({ where: { id: itemId }, data });
      await this.audit.log(
        {
          actorId: user.id,
          action:
            dto.status && dto.status !== item.status
              ? 'ITEM_STATUS_CHANGE'
              : 'UPDATE_ITEM',
          entity: 'TreatmentPlan',
          entityId: id,
          summary: item.serviceName,
          before: {
            itemId,
            stage: item.stage,
            quantity: item.quantity,
            toothNumber: item.toothNumber,
            status: item.status,
            visitId: item.visitId,
          },
          after: data,
        },
        tx,
      );
    });
    return toPlanDto(await this.load(id));
  }
}
