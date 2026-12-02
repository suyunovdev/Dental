import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpStatus } from '@nestjs/common';
import { Role } from '../generated/prisma/client.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../common/errors.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AuditService } from '../audit/audit.service.js';
import { PatientQueryDto } from './dto/patient-query.dto.js';
import { PatientsService } from './patients.service.js';

describe('PatientsService', () => {
  const patientRow = {
    id: 1,
    firstName: 'Jasur',
    lastName: 'Aliyev',
    middleName: null,
    birthDate: null,
    gender: null,
    phone: '+998901234567',
    phone2: null,
    address: null,
    allergies: null,
    note: null,
    telegramChatId: null,
    isArchived: false,
    createdById: 2,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const findMany = vi.fn();
  const findFirst = vi.fn();
  const count = vi.fn();
  const create = vi.fn();
  const update = vi.fn();
  const findUnique = vi.fn();
  const transaction = vi.fn(
    async (callback: (tx: unknown) => unknown) =>
      callback({ patient: { create, update } }),
  );
  const auditLog = vi.fn();
  const prisma = {
    patient: { findMany, findFirst, count, create, update, findUnique },
    $transaction: transaction,
  };
  let service: PatientsService;
  const user = (roles: Role[]): CurrentUserPayload => ({
    id: 2,
    fullName: 'Test User',
    username: 'test',
    roles,
    isActive: true,
    mustChangePassword: false,
  });

  beforeEach(() => {
    vi.clearAllMocks();
    service = new PatientsService(
      prisma as unknown as PrismaService,
      { log: auditLog } as unknown as AuditService,
    );
  });

  it('search raqamlari bilan telefon bo\'yicha sahifalab qidiradi', async () => {
    const query = Object.assign(new PatientQueryDto(), { search: '901234567' });
    findMany.mockResolvedValue([patientRow]);
    count.mockResolvedValue(1);

    await expect(service.findAll(query, user([Role.RECEPTIONIST]))).resolves.toMatchObject({
      items: [{ id: 1, fullName: 'Aliyev Jasur', phone: '+998901234567' }],
      total: 1,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isArchived: false, phone: { contains: '901234567' } } }),
    );
  });

  it('bemor yaratishda telefonni normallashtiradi va audit yozadi', async () => {
    findFirst.mockResolvedValue(null);
    create.mockResolvedValue(patientRow);

    await expect(
      service.create(
        { firstName: 'Jasur', lastName: 'Aliyev', phone: '90 123 45 67' },
        user([Role.RECEPTIONIST]),
      ),
    ).resolves.toMatchObject({ phone: '+998901234567' });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          phone: '+998901234567',
          createdById: 2,
        }),
      }),
    );
    expect(auditLog).toHaveBeenCalledOnce();
  });

  it('takroriy ism va telefonni mavjud ID bilan rad etadi', async () => {
    findFirst.mockResolvedValue({ id: 42 });

    await expect(
      service.create(
        { firstName: 'Jasur', lastName: 'Aliyev', phone: '901234567' },
        user([Role.RECEPTIONIST]),
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.PATIENT_DUPLICATE,
      status: HttpStatus.CONFLICT,
      details: { existingId: 42 },
    });
  });

  it('shifokorga telefonni tahrirlashga ruxsat bermaydi', async () => {
    await expect(
      service.update(
        1,
        { phone: '+998901112233' },
        user([Role.DOCTOR]),
      ),
    ).rejects.toMatchObject({
      code: ErrorCode.FORBIDDEN,
      status: HttpStatus.FORBIDDEN,
    });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('shifokorga allergiyani yangilashga ruxsat beradi', async () => {
    findUnique.mockResolvedValue(patientRow);
    update.mockResolvedValue({ ...patientRow, allergies: 'Penitsillin' });

    await expect(
      service.update(
        1,
        { allergies: 'Penitsillin' },
        user([Role.DOCTOR]),
      ),
    ).resolves.toMatchObject({ allergies: 'Penitsillin' });
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UPDATE', before: { allergies: null } }),
      expect.any(Object),
    );
  });

  it("null qiymat maydonni tozalaydi (500 emas)", async () => {
    findUnique.mockResolvedValue({ ...patientRow, middleName: 'Anvarovich', phone2: '+998911112233' });
    update.mockImplementation(({ data }) => Promise.resolve({ ...patientRow, ...data }));
    await service.update(
      1,
      { middleName: null, phone2: null, address: null } as unknown as Parameters<PatientsService['update']>[1],
      user([Role.RECEPTIONIST]),
    );
    expect(update.mock.calls[0][0].data).toMatchObject({ middleName: null, phone2: null, address: null });
  });

  it("archived=true (ADMIN): arxivdagilar ham — isArchived filtri yo'q; boshqa rolga 403", async () => {
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);
    await service.findAll({ archived: true, page: 1, pageSize: 20 } as never, user([Role.ADMIN]));
    expect(findMany.mock.calls[0][0].where).toEqual({});
    await expect(
      service.findAll({ archived: true, page: 1, pageSize: 20 } as never, user([Role.RECEPTIONIST])),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
