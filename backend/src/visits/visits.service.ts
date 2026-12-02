import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { AppointmentsService } from '../appointments/appointments.service.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { MedicalAccessService } from '../auth/medical-access.service.js';
import { assertFdiToothNumber } from '../dental-chart/fdi.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { Prisma, Role, VisitStatus } from '../generated/prisma/client.js';
import type { AddVisitServiceDto, UpdateVisitDto, VisitDto } from './dto/visit.dto.js';

const include = {
  patient: true,
  doctor: true,
  services: { orderBy: { id: 'asc' } },
} as const satisfies Prisma.VisitInclude;
type VisitRow = Prisma.VisitGetPayload<{ include: typeof include }>;

const fullName = (p: { lastName: string; firstName: string; middleName: string | null }) =>
  [p.lastName, p.firstName, p.middleName].filter(Boolean).join(' ');

export function toVisitDto(v: VisitRow): VisitDto {
  return {
    id: v.id,
    appointmentId: v.appointmentId,
    status: v.status,
    patient: {
      id: v.patient.id,
      fullName: fullName(v.patient),
      phone: v.patient.phone,
      birthDate: v.patient.birthDate?.toISOString().slice(0, 10) ?? null,
      allergies: v.patient.allergies,
    },
    doctor: { id: v.doctor.id, fullName: v.doctor.fullName, specialty: v.doctor.specialty, color: v.doctor.color },
    complaint: v.complaint,
    diagnosis: v.diagnosis,
    note: v.note,
    startedAt: v.startedAt.toISOString(),
    completedAt: v.completedAt?.toISOString() ?? null,
    services: v.services.map((s) => ({
      id: s.id,
      serviceId: s.serviceId,
      serviceName: s.serviceName,
      toothNumber: s.toothNumber,
      quantity: s.quantity,
      unitPrice: s.unitPrice,
      amount: s.amount,
    })),
    subtotal: v.subtotal,
    discountAmount: v.discountAmount,
    discountReason: v.discountReason,
    total: v.total,
  };
}

const forbidden = (message = "Bu tashrif sizniki emas") =>
  new AppException(ErrorCode.FORBIDDEN, HttpStatus.FORBIDDEN, message);
const notFound = () => new AppException(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Tashrif topilmadi');
const notOpen = () =>
  new AppException(ErrorCode.VISIT_NOT_OPEN, HttpStatus.UNPROCESSABLE_ENTITY, "Tashrif yopilgan, o'zgartirib bo'lmaydi");

/** api.md 4.7, arxitektura.md 7.2 — tashrif: boshlash, yuritish, yakunlash */
@Injectable()
export class VisitsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentsService,
    private readonly catalog: CatalogService,
    private readonly access: MedicalAccessService,
  ) {}

  private async load(id: number): Promise<VisitRow> {
    const v = await this.prisma.visit.findUnique({ where: { id }, include });
    if (!v) throw notFound();
    return v;
  }

  /** Faqat tashrif shifokori o'zgartiradi va faqat OPEN holatda */
  private async loadOwnOpen(id: number, user: CurrentUserPayload): Promise<VisitRow> {
    const v = await this.load(id);
    if (v.doctorId !== user.id) throw forbidden();
    if (v.status !== VisitStatus.OPEN) throw notOpen();
    return v;
  }

  private async recalc(tx: Prisma.TransactionClient, visitId: number) {
    const sum = await tx.visitService.aggregate({ where: { visitId }, _sum: { amount: true } });
    const visit = await tx.visit.findUniqueOrThrow({ where: { id: visitId } });
    const subtotal = sum._sum.amount ?? 0;
    await tx.visit.update({
      where: { id: visitId },
      data: { subtotal, total: Math.max(0, subtotal - visit.discountAmount) },
    });
  }

  async start(appointmentId: number, user: CurrentUserPayload): Promise<VisitDto> {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { visit: { select: { id: true } } },
    });
    if (!appointment) {
      throw new AppException(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Qabul topilmadi');
    }
    if (appointment.doctorId !== user.id) throw forbidden("Bu qabul sizniki emas");
    if (appointment.visit) {
      throw new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, 'Bu qabul uchun tashrif allaqachon boshlangan', {
        visitId: appointment.visit.id,
      });
    }
    const visit = await this.prisma.$transaction(async (tx) => {
      // status qoidasi (ARRIVED yoki bugungi SCHEDULED) markInProgress ichida tekshiriladi
      await this.appointments.markInProgress(appointmentId, tx);
      const created = await tx.visit.create({
        data: { appointmentId, patientId: appointment.patientId, doctorId: appointment.doctorId },
      });
      await tx.auditLog.create({
        data: { actorId: user.id, action: 'CREATE', entity: 'Visit', entityId: created.id, summary: 'Tashrif boshlandi' },
      });
      return created;
    });
    return toVisitDto(await this.load(visit.id));
  }

  async findOne(id: number, user: CurrentUserPayload): Promise<VisitDto> {
    const v = await this.load(id);
    if (!user.roles.includes(Role.ADMIN) && v.doctorId !== user.id) {
      await this.access.assertCanView(user, v.patientId);
    }
    return toVisitDto(v);
  }

  async update(id: number, dto: UpdateVisitDto, user: CurrentUserPayload): Promise<VisitDto> {
    const before = await this.loadOwnOpen(id, user);
    const data = {
      ...(dto.complaint !== undefined && { complaint: dto.complaint.trim() || null }),
      ...(dto.diagnosis !== undefined && { diagnosis: dto.diagnosis.trim() || null }),
      ...(dto.note !== undefined && { note: dto.note.trim() || null }),
    };
    await this.prisma.$transaction([
      this.prisma.visit.update({ where: { id }, data }),
      this.prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: 'UPDATE',
          entity: 'Visit',
          entityId: id,
          before: { complaint: before.complaint, diagnosis: before.diagnosis, note: before.note },
          after: data,
        },
      }),
    ]);
    return toVisitDto(await this.load(id));
  }

  async addService(id: number, dto: AddVisitServiceDto, user: CurrentUserPayload): Promise<VisitDto> {
    await this.loadOwnOpen(id, user);
    if (dto.toothNumber !== undefined) assertFdiToothNumber(dto.toothNumber);
    const service = await this.catalog.getActiveService(dto.serviceId);
    const quantity = dto.quantity ?? 1;
    await this.prisma.$transaction(async (tx) => {
      const line = await tx.visitService.create({
        data: {
          visitId: id,
          serviceId: service.id,
          serviceName: service.name,
          toothNumber: dto.toothNumber ?? null,
          quantity,
          unitPrice: service.price,
          amount: service.price * quantity,
        },
      });
      await this.recalc(tx, id);
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'ADD_SERVICE',
          entity: 'Visit',
          entityId: id,
          summary: `${service.name}${dto.toothNumber ? `, tish ${dto.toothNumber}` : ''} × ${quantity}`,
          after: { lineId: line.id, serviceId: service.id, unitPrice: service.price, quantity },
        },
      });
    });
    return toVisitDto(await this.load(id));
  }

  async removeService(id: number, lineId: number, user: CurrentUserPayload): Promise<VisitDto> {
    await this.loadOwnOpen(id, user);
    const line = await this.prisma.visitService.findFirst({ where: { id: lineId, visitId: id } });
    if (!line) throw new AppException(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Xizmat qatori topilmadi');
    await this.prisma.$transaction(async (tx) => {
      await tx.visitService.delete({ where: { id: lineId } });
      await this.recalc(tx, id);
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'REMOVE_SERVICE',
          entity: 'Visit',
          entityId: id,
          summary: `${line.serviceName} olib tashlandi`,
          before: { lineId, serviceId: line.serviceId, amount: line.amount },
        },
      });
    });
    return toVisitDto(await this.load(id));
  }

  /** Yakunlash: tashxis majburiy → summa, shifokor ulushi nusxasi → COMPLETED → qabul COMPLETED */
  async complete(id: number, user: CurrentUserPayload): Promise<VisitDto> {
    const v = await this.loadOwnOpen(id, user);
    if (!v.diagnosis?.trim()) {
      throw new AppException(ErrorCode.DIAGNOSIS_REQUIRED, HttpStatus.UNPROCESSABLE_ENTITY, 'Tashxis kiritilmagan');
    }
    await this.prisma.$transaction(async (tx) => {
      await this.recalc(tx, id);
      await tx.visit.update({
        where: { id },
        data: {
          status: VisitStatus.COMPLETED,
          completedAt: new Date(),
          doctorSharePercent: v.doctor.sharePercent,
        },
      });
      await this.appointments.markCompleted(v.appointmentId, tx);
      await tx.auditLog.create({
        data: { actorId: user.id, action: 'COMPLETE', entity: 'Visit', entityId: id, summary: 'Tashrif yakunlandi' },
      });
    });
    return toVisitDto(await this.load(id));
  }

  /** Bemor tashriflari tarixi — xizmatlari bilan, yangisi birinchi */
  async forPatient(patientId: number, user: CurrentUserPayload): Promise<VisitDto[]> {
    await this.access.assertCanView(user, patientId);
    const rows = await this.prisma.visit.findMany({
      where: { patientId },
      include,
      orderBy: { startedAt: 'desc' },
    });
    return rows.map(toVisitDto);
  }
}
