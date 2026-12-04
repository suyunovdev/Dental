import {
  ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException,
} from '@nestjs/common';
import { AppointmentStatus, Prisma, Role } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import type { AppointmentDto } from './dto/appointment.dto.js';
import type { AppointmentQueryDto } from './dto/appointment-query.dto.js';
import type { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import type { UpdateAppointmentDto } from './dto/update-appointment.dto.js';
import type { ChangeAppointmentStatusDto } from './dto/change-appointment-status.dto.js';
import { assertAppointmentTime, assertDateRange, assertWithinWorkingHours, tashkentDay } from './appointment-time.js';
import { assertStatusTransition } from './status-transitions.js';
import { assertNoAppointmentConflict, conflictException, exclusionConflictKind, findAppointmentConflict, isDatabaseDeadlock } from './appointment-conflict.js';

const appointmentInclude = {
  patient: true, doctor: true, chair: true, visit: { select: { id: true } },
} as const;
type AppointmentWithRelations = Prisma.AppointmentGetPayload<{ include: typeof appointmentInclude }>;

function serialize(item: AppointmentWithRelations): AppointmentDto {
  return {
    id: item.id, startAt: item.startAt.toISOString(), endAt: item.endAt.toISOString(),
    status: item.status, note: item.note, cancelReason: item.cancelReason,
    arrivedAt: item.arrivedAt?.toISOString() ?? null,
    patient: {
      id: item.patient.id,
      fullName: `${item.patient.lastName} ${item.patient.firstName}${item.patient.middleName ? ` ${item.patient.middleName}` : ''}`,
      phone: item.patient.phone,
      birthDate: item.patient.birthDate?.toISOString().slice(0, 10) ?? null,
    },
    doctor: {
      id: item.doctor.id, fullName: item.doctor.fullName,
      specialty: item.doctor.specialty, color: item.doctor.color,
    },
    chair: item.chair && { id: item.chair.id, name: item.chair.name, isActive: item.chair.isActive },
    visitId: item.visit?.id ?? null, createdAt: item.createdAt.toISOString(),
  };
}

function noAccess(): never {
  throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Ruxsat yo‘q' });
}

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: AppointmentQueryDto, user: CurrentUserPayload): Promise<AppointmentDto[]> {
    const { from, to } = assertDateRange(query.from, query.to);
    const doctorId = user.roles.includes(Role.DOCTOR) &&
      !user.roles.includes(Role.ADMIN) && !user.roles.includes(Role.RECEPTIONIST) ? user.id : query.doctorId;
    const rows = await this.prisma.appointment.findMany({
      where: { startAt: { gte: from, lte: to }, doctorId, chairId: query.chairId, status: query.status },
      include: appointmentInclude, orderBy: { startAt: 'asc' },
    });
    return rows.map(serialize);
  }

  async findOne(id: number, user: CurrentUserPayload): Promise<AppointmentDto> {
    const row = await this.prisma.appointment.findUnique({ where: { id }, include: appointmentInclude });
    if (!row) throw new NotFoundException({ statusCode: 404, code: 'APPOINTMENT_NOT_FOUND', message: 'Qabul topilmadi' });
    if (user.roles.includes(Role.DOCTOR) && !user.roles.includes(Role.ADMIN) &&
      !user.roles.includes(Role.RECEPTIONIST) && row.doctorId !== user.id) noAccess();
    return serialize(row);
  }

  async findPatientAppointments(patientId: number, user: CurrentUserPayload): Promise<AppointmentDto[]> {
    const rows = await this.prisma.appointment.findMany({
      where: {
        patientId,
        ...(user.roles.includes(Role.DOCTOR) && !user.roles.includes(Role.ADMIN) &&
          !user.roles.includes(Role.RECEPTIONIST) ? { doctorId: user.id } : {}),
      },
      include: appointmentInclude, orderBy: { startAt: 'desc' },
    });
    return rows.map(serialize);
  }

  private async assertCanBook(patientId: number, doctorId: number, chairId: number | null,
    startAt: Date, endAt: Date): Promise<void> {
    assertAppointmentTime(startAt, endAt);
    const [patient, doctor, chair, schedule] = await Promise.all([
      this.prisma.patient.findUnique({ where: { id: patientId }, select: { isArchived: true } }),
      this.prisma.user.findUnique({ where: { id: doctorId }, select: { isActive: true, roles: true } }),
      chairId === null ? Promise.resolve(null) : this.prisma.chair.findUnique({ where: { id: chairId }, select: { isActive: true } }),
      this.prisma.doctorSchedule.findUnique({
        where: { doctorId_weekday: { doctorId, weekday: this.weekday(startAt) } },
        select: { weekday: true, startMinute: true, endMinute: true },
      }),
    ]);
    if (!patient) throw new NotFoundException({ statusCode: 404, code: 'PATIENT_NOT_FOUND', message: 'Bemor topilmadi' });
    if (patient.isArchived) throw new UnprocessableEntityException({ statusCode: 422, code: 'PATIENT_ARCHIVED', message: 'Arxivlangan bemor' });
    if (!doctor || !doctor.isActive || !doctor.roles.includes(Role.DOCTOR)) {
      throw new UnprocessableEntityException({ statusCode: 422, code: 'DOCTOR_UNAVAILABLE', message: 'Shifokor faol emas' });
    }
    if (chairId !== null && (!chair || !chair.isActive)) {
      throw new UnprocessableEntityException({ statusCode: 422, code: 'CHAIR_UNAVAILABLE', message: 'Kreslo faol emas' });
    }
    assertWithinWorkingHours(startAt, endAt, schedule);
  }

  private weekday(date: Date): number {
    const day = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tashkent', weekday: 'short' }).format(date);
    return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(day) + 1;
  }

  async create(dto: CreateAppointmentDto, user: CurrentUserPayload): Promise<AppointmentDto> {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    await this.assertCanBook(dto.patientId, dto.doctorId, dto.chairId ?? null, startAt, endAt);
    const row = await this.withConflictMapping(dto.doctorId, dto.chairId ?? null, startAt, endAt, undefined, () => this.prisma.$transaction(async (tx) => {
      await assertNoAppointmentConflict(tx, dto.doctorId, dto.chairId ?? null, startAt, endAt);
      const created = await tx.appointment.create({
        data: { patientId: dto.patientId, doctorId: dto.doctorId, chairId: dto.chairId,
          startAt, endAt, note: dto.note, createdById: user.id },
        include: appointmentInclude,
      });
      await tx.auditLog.create({ data: { actorId: user.id, action: 'CREATE', entity: 'Appointment',
        entityId: created.id, after: { startAt: dto.startAt, endAt: dto.endAt, doctorId: dto.doctorId } } });
      return created;
    }));
    return serialize(row);
  }

  async update(id: number, dto: UpdateAppointmentDto, user: CurrentUserPayload): Promise<AppointmentDto> {
    const current = await this.prisma.appointment.findUnique({ where: { id } });
    if (!current) throw new NotFoundException({ statusCode: 404, code: 'APPOINTMENT_NOT_FOUND', message: 'Qabul topilmadi' });
    if (current.status !== AppointmentStatus.SCHEDULED && current.status !== AppointmentStatus.ARRIVED) {
      throw new UnprocessableEntityException({ statusCode: 422, code: 'INVALID_STATUS_TRANSITION', message: 'Qabulni ko‘chirib bo‘lmaydi' });
    }
    const startAt = dto.startAt ? new Date(dto.startAt) : current.startAt;
    const endAt = dto.endAt ? new Date(dto.endAt) : current.endAt;
    const doctorId = dto.doctorId ?? current.doctorId;
    const chairId = dto.chairId ?? current.chairId;
    await this.assertCanBook(current.patientId, doctorId, chairId, startAt, endAt);
    const row = await this.withConflictMapping(doctorId, chairId, startAt, endAt, id, () => this.prisma.$transaction(async (tx) => {
      await assertNoAppointmentConflict(tx, doctorId, chairId, startAt, endAt, id);
      const updated = await tx.appointment.update({ where: { id }, data: {
        startAt, endAt, doctorId, chairId, note: dto.note,
        ...(tashkentDay(startAt) !== tashkentDay(current.startAt) ? { reminderSentAt: null } : {}),
      }, include: appointmentInclude });
      await tx.auditLog.create({ data: { actorId: user.id, action: 'UPDATE', entity: 'Appointment', entityId: id,
        before: { startAt: current.startAt.toISOString(), endAt: current.endAt.toISOString(), doctorId: current.doctorId },
        after: { startAt: startAt.toISOString(), endAt: endAt.toISOString(), doctorId } } });
      return updated;
    }));
    return serialize(row);
  }

  async changeStatus(id: number, dto: ChangeAppointmentStatusDto, user: CurrentUserPayload): Promise<AppointmentDto> {
    const current = await this.prisma.appointment.findUnique({ where: { id } });
    if (!current) throw new NotFoundException({ statusCode: 404, code: 'APPOINTMENT_NOT_FOUND', message: 'Qabul topilmadi' });
    assertStatusTransition(current.status, dto.status, { startAt: current.startAt, doctorId: current.doctorId,
      actorId: user.id, roles: user.roles, reason: dto.reason, now: new Date() });
    const row = await this.withConflictMapping(current.doctorId, current.chairId, current.startAt, current.endAt, id,
      () => this.prisma.$transaction(async (tx) => {
      if (current.status === AppointmentStatus.NO_SHOW && dto.status === AppointmentStatus.ARRIVED) {
        await assertNoAppointmentConflict(tx, current.doctorId, current.chairId, current.startAt, current.endAt, id);
      }
      const updated = await tx.appointment.update({ where: { id }, data: {
        status: dto.status,
        ...(dto.status === AppointmentStatus.ARRIVED ? { arrivedAt: new Date() } : {}),
        ...(dto.status === AppointmentStatus.SCHEDULED ? { arrivedAt: null } : {}),
        ...(dto.status === AppointmentStatus.CANCELLED ? { cancelReason: dto.reason?.trim() } : {}),
      }, include: appointmentInclude });
      await tx.auditLog.create({ data: { actorId: user.id, action: 'STATUS_CHANGE', entity: 'Appointment', entityId: id,
        before: { status: current.status }, after: { status: dto.status, reason: dto.reason ?? null } } });
      return updated;
    }));
    return serialize(row);
  }

  private async withConflictMapping<T>(doctorId: number, chairId: number | null,
    startAt: Date, endAt: Date, excludeId: number | undefined, work: () => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await work();
      } catch (error) {
        const kind = exclusionConflictKind(error);
        if (kind) {
          const found = await findAppointmentConflict(this.prisma as unknown as Prisma.TransactionClient,
            doctorId, chairId, startAt, endAt, excludeId);
          throw conflictException(kind, found?.kind === kind ? found.row : undefined);
        }
        // Ikki exclusion constraint parallel INSERTda 40P01 berishi mumkin.
        // Butun tranzaksiyani qayta boshlaganda yutgan yozuv ko'rinadi va 409 qaytadi.
        if (attempt === 0 && isDatabaseDeadlock(error)) continue;
        throw error;
      }
    }
    throw new Error('Qabul tranzaksiyasi tugamadi');
  }

  async markInProgress(id: number, tx: Prisma.TransactionClient): Promise<void> {
    await this.markVisitStatus(id, tx, AppointmentStatus.IN_PROGRESS);
  }

  async markCompleted(id: number, tx: Prisma.TransactionClient): Promise<void> {
    await this.markVisitStatus(id, tx, AppointmentStatus.COMPLETED);
  }

  private async markVisitStatus(id: number, tx: Prisma.TransactionClient,
    status: AppointmentStatus): Promise<void> {
    const current = await tx.appointment.findUnique({ where: { id } });
    if (!current) throw new NotFoundException({ statusCode: 404, code: 'APPOINTMENT_NOT_FOUND', message: 'Qabul topilmadi' });
    assertStatusTransition(current.status, status, { startAt: current.startAt, doctorId: current.doctorId,
      actorId: current.doctorId, roles: [Role.DOCTOR], now: new Date(), viaVisits: true });
    await tx.appointment.update({ where: { id }, data: { status } });
    await tx.auditLog.create({ data: { actorId: current.doctorId, action: 'STATUS_CHANGE', entity: 'Appointment', entityId: id,
      before: { status: current.status }, after: { status } } });
  }
}
