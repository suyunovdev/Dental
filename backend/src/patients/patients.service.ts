import { HttpStatus, Injectable } from '@nestjs/common';
import type { Patient, Prisma } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/client.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { Paginated, paginate } from '../common/dto/pagination.dto.js';
import { normalizePhone } from '../common/phone.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { CreatePatientDto } from './dto/create-patient.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';
import { PatientQueryDto } from './dto/patient-query.dto.js';
import { PatientDto, PatientShortDto } from './dto/patient.dto.js';

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private toDto(patient: Patient): PatientDto {
    return {
      id: patient.id,
      firstName: patient.firstName,
      lastName: patient.lastName,
      middleName: patient.middleName,
      fullName: this.fullName(patient),
      birthDate: patient.birthDate?.toISOString().slice(0, 10) ?? null,
      gender: patient.gender,
      phone: patient.phone,
      phone2: patient.phone2,
      address: patient.address,
      allergies: patient.allergies,
      note: patient.note,
      isArchived: patient.isArchived,
      telegramLinked: Boolean(patient.telegramChatId),
      createdAt: patient.createdAt.toISOString(),
      updatedAt: patient.updatedAt.toISOString(),
    };
  }

  private fullName(patient: Pick<Patient, 'firstName' | 'lastName' | 'middleName'>): string {
    return [patient.lastName, patient.firstName, patient.middleName]
      .filter(Boolean)
      .join(' ');
  }

  private assertRole(user: CurrentUserPayload, allowedRoles: Role[]): void {
    if (!allowedRoles.some((role) => user.roles.includes(role))) {
      this.throwForbidden();
    }
  }

  private throwForbidden(): never {
    throw new AppException(
      ErrorCode.FORBIDDEN,
      HttpStatus.FORBIDDEN,
      'Bu amalni bajarishga ruxsat yo\'q',
    );
  }

  private requirePhone(value: string): string {
    const phone = normalizePhone(value);
    if (!phone) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Telefon raqami noto\'g\'ri',
      );
    }
    return phone;
  }

  private optionalPhone(value: string | null | undefined): string | null {
    if (value == null || value.trim() === '') {
      return null;
    }
    return this.requirePhone(value);
  }

  private async findDuplicate(
    phone: string,
    firstName: string,
    lastName: string,
    excludeId?: number,
  ): Promise<number | null> {
    const existing = await this.prisma.patient.findFirst({
      where: {
        phone,
        firstName: { equals: firstName, mode: 'insensitive' },
        lastName: { equals: lastName, mode: 'insensitive' },
        ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
      },
      select: { id: true },
    });
    return existing?.id ?? null;
  }

  private throwDuplicate(existingId: number): never {
    throw new AppException(
      ErrorCode.PATIENT_DUPLICATE,
      HttpStatus.CONFLICT,
      'Shu telefon va ism bilan bemor bor',
      { existingId },
    );
  }

  async findAll(
    query: PatientQueryDto,
    user: CurrentUserPayload,
  ): Promise<Paginated<PatientDto>> {
    if (query.archived) {
      this.assertRole(user, [Role.ADMIN]);
    }

    // archived=true (faqat ADMIN): arxivdagilar ham ko'rinadi; aks holda faqat faol bemorlar
    const where: Prisma.PatientWhereInput = query.archived ? {} : { isArchived: false };
    const search = query.search?.trim();
    if (search) {
      const digits = search.replace(/\D/g, '');
      if (digits.length >= 3) {
        where.phone = { contains: digits };
      } else {
        where.AND = search.split(/\s+/).filter(Boolean).map((term) => ({
          OR: [
            { firstName: { contains: term, mode: 'insensitive' } },
            { lastName: { contains: term, mode: 'insensitive' } },
            { middleName: { contains: term, mode: 'insensitive' } },
          ],
        }));
      }
    }

    const [patients, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        skip: query.skip,
        take: query.take,
      }),
      this.prisma.patient.count({ where }),
    ]);

    return paginate(patients.map((patient) => this.toDto(patient)), total, query);
  }

  async checkPhone(
    value: string,
    user: CurrentUserPayload,
  ): Promise<PatientShortDto[]> {
    this.assertRole(user, [Role.ADMIN, Role.RECEPTIONIST]);
    const phone = this.requirePhone(value);
    const patients = await this.prisma.patient.findMany({
      where: { phone },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select: {
        id: true,
        firstName: true,
        lastName: true,
        middleName: true,
        phone: true,
        birthDate: true,
      },
    });

    return patients.map((patient) => ({
      id: patient.id,
      fullName: this.fullName(patient),
      phone: patient.phone,
      birthDate: patient.birthDate?.toISOString().slice(0, 10) ?? null,
    }));
  }

  async create(
    dto: CreatePatientDto,
    user: CurrentUserPayload,
  ): Promise<PatientDto> {
    this.assertRole(user, [Role.ADMIN, Role.RECEPTIONIST]);

    const firstName = dto.firstName.trim();
    const lastName = dto.lastName.trim();
    const phone = this.requirePhone(dto.phone);
    const existingId = await this.findDuplicate(phone, firstName, lastName);
    if (existingId !== null) {
      this.throwDuplicate(existingId);
    }

    const patient = await this.prisma.$transaction(async (tx) => {
      const created = await tx.patient.create({
        data: {
          firstName,
          lastName,
          middleName: dto.middleName?.trim() || null,
          birthDate: dto.birthDate ? new Date(dto.birthDate) : null,
          gender: dto.gender ?? null,
          phone,
          phone2: this.optionalPhone(dto.phone2),
          address: dto.address?.trim() || null,
          allergies: dto.allergies?.trim() || null,
          note: dto.note?.trim() || null,
          createdById: user.id,
        },
      });
      await this.audit.log(
        {
          actorId: user.id,
          action: 'CREATE',
          entity: 'Patient',
          entityId: created.id,
          summary: `Bemor yaratildi: ${this.fullName(created)}`,
          after: {
            firstName: created.firstName,
            lastName: created.lastName,
            middleName: created.middleName,
            phone: created.phone,
          },
        },
        tx,
      );
      return created;
    });

    return this.toDto(patient);
  }

  async findOne(id: number, user: CurrentUserPayload): Promise<PatientDto> {
    const patient = await this.prisma.patient.findUnique({ where: { id } });
    if (!patient || (patient.isArchived && !user.roles.includes(Role.ADMIN))) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Bemor topilmadi',
      );
    }
    return this.toDto(patient);
  }

  async update(
    id: number,
    dto: UpdatePatientDto,
    user: CurrentUserPayload,
  ): Promise<PatientDto> {
    const hasFullAccess =
      user.roles.includes(Role.ADMIN) ||
      user.roles.includes(Role.RECEPTIONIST);
    if (!hasFullAccess && user.roles.includes(Role.DOCTOR)) {
      if (Object.keys(dto).some((field) => field !== 'allergies')) {
        this.throwForbidden();
      }
    } else if (!hasFullAccess) {
      this.assertRole(user, [Role.ADMIN, Role.RECEPTIONIST]);
    }

    const before = await this.prisma.patient.findUnique({ where: { id } });
    if (!before) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Bemor topilmadi',
      );
    }

    const data: Prisma.PatientUpdateInput = {};
    if (dto.firstName !== undefined) data.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) data.lastName = dto.lastName.trim();
    if (dto.middleName !== undefined) data.middleName = dto.middleName?.trim() || null;
    if (dto.birthDate !== undefined) {
      data.birthDate = dto.birthDate ? new Date(dto.birthDate) : null;
    }
    if (dto.gender !== undefined) data.gender = dto.gender ?? null;
    if (dto.phone !== undefined) data.phone = this.requirePhone(dto.phone);
    if (dto.phone2 !== undefined) data.phone2 = this.optionalPhone(dto.phone2);
    if (dto.address !== undefined) data.address = dto.address?.trim() || null;
    if (dto.allergies !== undefined) data.allergies = dto.allergies?.trim() || null;
    if (dto.note !== undefined) data.note = dto.note?.trim() || null;
    if (Object.keys(data).length === 0) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Kamida bitta maydon yuborilishi kerak',
      );
    }

    if (
      dto.firstName !== undefined ||
      dto.lastName !== undefined ||
      dto.phone !== undefined
    ) {
      const firstName = typeof data.firstName === 'string' ? data.firstName : before.firstName;
      const lastName = typeof data.lastName === 'string' ? data.lastName : before.lastName;
      const phone = typeof data.phone === 'string' ? data.phone : before.phone;
      const existingId = await this.findDuplicate(phone, firstName, lastName, id);
      if (existingId !== null) {
        this.throwDuplicate(existingId);
      }
    }

    const beforeAudit: Record<string, unknown> = {};
    const afterAudit: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(data)) {
      beforeAudit[field] = before[field as keyof Patient];
      afterAudit[field] = value;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.patient.update({ where: { id }, data });
      await this.audit.log(
        {
          actorId: user.id,
          action: 'UPDATE',
          entity: 'Patient',
          entityId: id,
          summary: `Bemor yangilandi: ${this.fullName(result)}`,
          before: beforeAudit,
          after: afterAudit,
        },
        tx,
      );
      return result;
    });

    return this.toDto(updated);
  }

  async archive(id: number, user: CurrentUserPayload): Promise<PatientDto> {
    return this.setArchived(id, true, user);
  }

  async unarchive(id: number, user: CurrentUserPayload): Promise<PatientDto> {
    return this.setArchived(id, false, user);
  }

  private async setArchived(
    id: number,
    isArchived: boolean,
    user: CurrentUserPayload,
  ): Promise<PatientDto> {
    this.assertRole(user, [Role.ADMIN]);
    const before = await this.prisma.patient.findUnique({ where: { id } });
    if (!before) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Bemor topilmadi',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const patient = await tx.patient.update({
        where: { id },
        data: { isArchived },
      });
      await this.audit.log(
        {
          actorId: user.id,
          action: isArchived ? 'ARCHIVE' : 'UNARCHIVE',
          entity: 'Patient',
          entityId: id,
          summary: `Bemor ${isArchived ? 'arxivlandi' : 'arxivdan chiqarildi'}`,
          before: { isArchived: before.isArchived },
          after: { isArchived: patient.isArchived },
        },
        tx,
      );
      return patient;
    });

    return this.toDto(updated);
  }
}
