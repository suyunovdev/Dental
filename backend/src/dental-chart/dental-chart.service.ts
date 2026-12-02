import { ForbiddenException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { Prisma, VisitStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MedicalAccessService } from '../auth/medical-access.service.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import type { CreateToothRecordDto, ToothDoctorDto, ToothRecordDto, ToothStateDto } from './dto/tooth.dto.js';
import { assertFdiToothNumber } from './fdi.js';

const toothInclude = { doctor: { select: { id: true, fullName: true, specialty: true, color: true } } } as const;
type ToothWithDoctor = Prisma.ToothRecordGetPayload<{ include: typeof toothInclude }>;

function doctorDto(item: ToothWithDoctor): ToothDoctorDto {
  return item.doctor;
}

function recordDto(item: ToothWithDoctor): ToothRecordDto {
  return { id: item.id, toothNumber: item.toothNumber, status: item.status, note: item.note,
    visitId: item.visitId, doctor: doctorDto(item), createdAt: item.createdAt.toISOString() };
}

@Injectable()
export class DentalChartService {
  constructor(private readonly prisma: PrismaService, private readonly access: MedicalAccessService) {}

  async current(patientId: number, user: CurrentUserPayload): Promise<ToothStateDto[]> {
    await this.access.assertCanView(user, patientId);
    const records = await this.prisma.toothRecord.findMany({
      where: { patientId }, include: toothInclude,
      orderBy: [{ toothNumber: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
      distinct: ['toothNumber'],
    });
    return records.map((item) => ({ toothNumber: item.toothNumber, status: item.status,
      note: item.note, updatedAt: item.createdAt.toISOString(), doctor: doctorDto(item) }));
  }

  async history(patientId: number, toothNumber: number, user: CurrentUserPayload): Promise<ToothRecordDto[]> {
    assertFdiToothNumber(toothNumber);
    await this.access.assertCanView(user, patientId);
    const records = await this.prisma.toothRecord.findMany({
      where: { patientId, toothNumber }, include: toothInclude,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return records.map(recordDto);
  }

  async create(patientId: number, dto: CreateToothRecordDto, user: CurrentUserPayload): Promise<ToothRecordDto> {
    assertFdiToothNumber(dto.toothNumber);
    const visit = await this.prisma.visit.findUnique({
      where: { id: dto.visitId }, select: { patientId: true, doctorId: true, status: true },
    });
    if (!visit || visit.status !== VisitStatus.OPEN) {
      throw new UnprocessableEntityException({ statusCode: 422, code: 'VISIT_NOT_OPEN', message: 'Ochiq tashrif topilmadi' });
    }
    if (visit.patientId !== patientId || visit.doctorId !== user.id) {
      throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Boshqa shifokor tashrifiga ruxsat yo‘q' });
    }
    const record = await this.prisma.$transaction(async (tx) => {
      const created = await tx.toothRecord.create({
        data: { patientId, toothNumber: dto.toothNumber, status: dto.status,
          visitId: dto.visitId, note: dto.note, doctorId: user.id }, include: toothInclude,
      });
      await tx.auditLog.create({ data: { actorId: user.id, action: 'CREATE', entity: 'ToothRecord',
        entityId: created.id, after: { patientId, toothNumber: dto.toothNumber, status: dto.status, visitId: dto.visitId } } });
      return created;
    });
    return recordDto(record);
  }
}
