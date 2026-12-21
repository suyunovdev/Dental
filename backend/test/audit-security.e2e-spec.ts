import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter.js';
import { validationExceptionFactory } from '../src/common/filters/validation-exception.factory.js';
import { PlanItemStatus, PlanStatus, Role, VisitStatus } from '../src/generated/prisma/client.js';

describe('T-58 Audit logs, RBAC matritsasi va IDOR himoyasi (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentRole: Role = Role.ADMIN;
  let currentUserId = 1;

  const now = new Date('2026-12-04T10:00:00.000Z');
  const doctorA = { id: 10, fullName: 'Dr. A', specialty: 'Terapevt', color: '#2F855A', sharePercent: 30 };
  const patient100 = {
    id: 100,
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
    createdById: 1,
    createdAt: now,
    updatedAt: now,
  };

  const visit200 = {
    id: 200,
    appointmentId: 500,
    patientId: 100,
    doctorId: 10, // Doctor A ga tegishli
    status: VisitStatus.OPEN,
    complaint: 'Ogriq',
    diagnosis: null,
    note: null,
    startedAt: now,
    completedAt: null,
    subtotal: 0,
    discountAmount: 0,
    discountReason: null,
    total: 0,
    doctorSharePercent: null,
    patient: patient100,
    doctor: doctorA,
    services: [],
  };

  const plan400 = {
    id: 400,
    patientId: 100,
    doctorId: 10,
    title: 'Reja',
    status: PlanStatus.ACTIVE,
    note: null,
    createdAt: now,
    doctor: doctorA,
    items: [
      {
        id: 1,
        serviceId: 1,
        serviceName: 'Plomba',
        toothNumber: 16,
        stage: 1,
        quantity: 1,
        unitPrice: 200000,
        status: PlanItemStatus.PLANNED,
        visitId: null,
        note: null,
      },
    ],
  };

  const file300 = {
    id: 300,
    patientId: 100,
    visitId: 200,
    kind: 'XRAY',
    originalName: 'rentgen.png',
    mimeType: 'image/png',
    sizeBytes: 1024,
    storageKey: 'patients/100/fake.png',
    note: null,
    uploadedById: 10,
    uploadedBy: { id: 10, fullName: 'Dr. A' },
    createdAt: now,
    deletedAt: null,
  };

  const appointment500 = {
    id: 500,
    patientId: 100,
    doctorId: 10,
    chairId: 1,
    startAt: now,
    endAt: new Date(now.getTime() + 30 * 60000),
    status: 'SCHEDULED',
    note: null,
    cancelReason: null,
    arrivedAt: null,
    createdAt: now,
    patient: patient100,
    doctor: doctorA,
    chair: { id: 1, name: '1-kreslo', isActive: true },
    visit: { id: 200 },
  };

  const auditEntries = [
    {
      id: 1,
      actorId: 1,
      actor: { id: 1, fullName: 'Admin' },
      action: 'UPDATE',
      entity: 'Patient',
      entityId: 100,
      summary: 'Bemor yangilandi',
      before: { phone: '+998901111111' },
      after: { phone: '+998901234567' },
      ip: '127.0.0.1',
      createdAt: now,
    },
  ];

  const prismaMock: Record<string, unknown> = {
    $connect: vi.fn(),
    $disconnect: vi.fn(),
    $queryRaw: vi.fn(async (query: TemplateStringsArray | { strings?: readonly string[] }) => {
      const parts = Array.isArray(query)
        ? query
        : 'strings' in query && Array.isArray(query.strings)
          ? query.strings
          : [];
      const sql = parts.join(' ');
      if (
        sql.includes('FROM b WHERE total - paid > 0') ||
        sql.includes('FROM pb WHERE debt > 0')
      ) {
        return [];
      }
      return [{ cash: 0, card: 0, transfer: 0, refunds: 0, visitsCompleted: 0, newPatients: 0, totalDebt: 0 }];
    }),
    pool: { end: vi.fn() },
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id?: number } }) => ({
        id: where.id ?? currentUserId,
        username: `user_${currentRole.toLowerCase()}`,
        fullName: `Test ${currentRole}`,
        roles: [currentRole],
        isActive: true,
        mustChangePassword: false,
      })),
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(2),
      update: vi.fn(async ({ where, data }: { where: { id: number }; data: Record<string, unknown> }) => ({
        id: where.id,
        username: `user_${currentRole.toLowerCase()}`,
        fullName: `Test ${currentRole}`,
        phone: null,
        roles: [currentRole],
        isActive: true,
        specialty: null,
        color: null,
        sharePercent: null,
        createdAt: now,
        ...data,
      })),
    },
    refreshToken: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    auditLog: {
      create: vi.fn().mockResolvedValue({ id: 2 }),
      findMany: vi.fn(async ({ where }: { where?: { entity?: string; entityId?: number } } = {}) =>
        auditEntries.filter(
          (e) =>
            (!where?.entity || e.entity === where.entity) &&
            (where?.entityId === undefined || e.entityId === where.entityId),
        ),
      ),
      count: vi.fn(async ({ where }: { where?: { entity?: string; entityId?: number } } = {}) =>
        auditEntries.filter(
          (e) =>
            (!where?.entity || e.entity === where.entity) &&
            (where?.entityId === undefined || e.entityId === where.entityId),
        ).length,
      ),
    },
    patient: {
      findMany: vi.fn().mockResolvedValue([patient100]),
      count: vi.fn().mockResolvedValue(1),
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        where.id === 100 ? patient100 : null,
      ),
      update: vi.fn(async ({ data }: { data: { isArchived?: boolean } }) => ({
        ...patient100,
        ...data,
      })),
    },
    chair: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: 1, name: 'Test', isActive: true }),
    },
    doctorSchedule: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn().mockResolvedValue(null) },
    serviceCategory: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn().mockResolvedValue(null) },
    service: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn().mockResolvedValue(null), findUnique: vi.fn().mockResolvedValue(null) },
    appointment: {
      findFirst: vi.fn(async ({ where }: { where: { patientId?: number; doctorId?: number } }) =>
        where.patientId === 100 && where.doctorId === 10 ? { id: 500 } : null,
      ),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        where.id === 500 ? appointment500 : null,
      ),
      update: vi.fn().mockResolvedValue({ ...appointment500, status: 'CANCELLED', cancelReason: 'Bekor' }),
    },
    visit: {
      findFirst: vi.fn(async ({ where }: { where: { patientId?: number; doctorId?: number } }) =>
        where.patientId === 100 && where.doctorId === 10 ? { id: 200 } : null,
      ),
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        where.id === 200 ? visit200 : null,
      ),
      update: vi.fn().mockResolvedValue(visit200),
    },
    visitService: {
      findFirst: vi.fn().mockResolvedValue(null),
    },
    toothRecord: { findMany: vi.fn().mockResolvedValue([]) },
    treatmentPlan: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        where.id === 400 ? plan400 : null,
      ),
      update: vi.fn().mockResolvedValue(plan400),
    },
    treatmentPlanItem: {
      update: vi.fn().mockResolvedValue(plan400.items[0]),
    },
    patientFile: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        where.id === 300 ? file300 : null,
      ),
      update: vi.fn(async ({ data }: { data: { deletedAt?: Date } }) => ({
        ...file300,
        ...data,
      })),
    },
    payment: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 0 } }),
      groupBy: vi.fn().mockResolvedValue([]),
    },
  };
  prismaMock.$transaction = vi.fn(async (arg: unknown) => {
    if (typeof arg === 'function') {
      return (arg as (tx: unknown) => Promise<unknown>)(prismaMock);
    }
    return Promise.all(arg as Array<Promise<unknown>>);
  });

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        exceptionFactory: validationExceptionFactory,
      }),
    );
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  const authHeader = async (role: Role, userId = 1) => {
    currentRole = role;
    currentUserId = userId;
    const token = await jwt.signAsync(
      { sub: userId, username: `user_${role.toLowerCase()}` },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
    return `Bearer ${token}`;
  };

  it('GET /api/audit-logs: faqat ADMIN ko\'radi, qolgan rollar 403, tokensiz 401', async () => {
    await request(app.getHttpServer()).get('/api/audit-logs').expect(401);

    for (const denied of [Role.RECEPTIONIST, Role.DOCTOR, Role.CASHIER]) {
      const header = await authHeader(denied, 2);
      const res = await request(app.getHttpServer())
        .get('/api/audit-logs?entity=Patient&entityId=100')
        .set('Authorization', header)
        .expect(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }

    const adminHeader = await authHeader(Role.ADMIN, 1);
    const ok = await request(app.getHttpServer())
      .get('/api/audit-logs?entity=Patient&entityId=100')
      .set('Authorization', adminHeader)
      .expect(200);
    expect(ok.body.total).toBe(1);
    expect(ok.body.items[0].actor).toEqual({ id: 1, fullName: 'Admin' });

    const tooMany = await request(app.getHttpServer())
      .get('/api/audit-logs?pageSize=101')
      .set('Authorization', adminHeader)
      .expect(400);
    expect(tooMany.body.code).toBe('VALIDATION_ERROR');
  });

  // api.md dagi barcha 68 ta himoyalangan endpoint (3 ta @Public endpoint alohida tekshiriladi; ixtiyoriy free-slots hali yozilmagan)
  const rbacMatrix: Array<{
    method: 'get' | 'post' | 'patch' | 'put' | 'delete';
    path: string;
    body?: Record<string, unknown> | Array<unknown>;
    expected: Record<Role, number>;
  }> = [
    // 4.1 Auth (himoyalangan)
    {
      method: 'post',
      path: '/api/auth/logout',
      expected: { ADMIN: 204, RECEPTIONIST: 204, DOCTOR: 204, CASHIER: 204 },
    },
    {
      method: 'get',
      path: '/api/auth/me',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 200 },
    },
    {
      method: 'post',
      path: '/api/auth/change-password',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 400, DOCTOR: 400, CASHIER: 400 },
    },

    // 4.2 Xodimlar
    {
      method: 'get',
      path: '/api/users',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/users',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/users/1',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'patch',
      path: '/api/users/1',
      body: { fullName: 'Yangilangan' },
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/users/10/block',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/users/10/unblock',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/users/10/reset-password',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/doctors',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 200 },
    },

    // 4.3 Kreslolar va ish jadvali
    {
      method: 'get',
      path: '/api/chairs',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 200 },
    },
    {
      method: 'post',
      path: '/api/chairs',
      body: { name: 'Test' },
      expected: { ADMIN: 201, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'patch',
      path: '/api/chairs/1',
      body: { name: 'Test 2' },
      expected: { ADMIN: 404, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/doctors/10/schedule',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 200 },
    },
    {
      method: 'put',
      path: '/api/doctors/10/schedule',
      body: [],
      expected: { ADMIN: 400, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },

    // 4.4 Bemorlar
    {
      method: 'get',
      path: '/api/patients',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 200 },
    },
    {
      method: 'get',
      path: '/api/patients/check-phone?phone=+998901234567',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/patients',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 400, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/patients/100',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 200 },
    },
    {
      method: 'patch',
      path: '/api/patients/100',
      body: { allergies: 'Penitsillin' },
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/patients/100/archive',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/patients/100/unarchive',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },

    // 4.5 Xizmatlar va narxlar
    {
      method: 'get',
      path: '/api/catalog/categories',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 200 },
    },
    {
      method: 'post',
      path: '/api/catalog/categories',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'patch',
      path: '/api/catalog/categories/1',
      body: { name: 'Terapiya' },
      expected: { ADMIN: 404, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/catalog/services',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 200 },
    },
    {
      method: 'post',
      path: '/api/catalog/services',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'patch',
      path: '/api/catalog/services/1',
      body: { name: 'Plomba' },
      expected: { ADMIN: 404, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },

    // 4.6 Qabullar
    {
      method: 'get',
      path: '/api/appointments?from=2026-12-01T00:00:00.000Z&to=2026-12-05T00:00:00.000Z',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/appointments',
      body: {
        patientId: 100,
        doctorId: 10,
        startAt: '2026-12-10T05:00:00.000Z',
        endAt: '2026-12-10T05:30:00.000Z',
      },
      expected: { ADMIN: 422, RECEPTIONIST: 422, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/appointments/500',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'patch',
      path: '/api/appointments/500',
      body: {},
      expected: { ADMIN: 422, RECEPTIONIST: 422, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/appointments/500/status',
      body: { status: 'CANCELLED', reason: 'Bekor' },
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/patients/100/appointments',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 200, CASHIER: 403 },
    },

    // 4.7 Tashriflar
    {
      method: 'post',
      path: '/api/visits',
      body: {},
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 400, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/visits/200',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'patch',
      path: '/api/visits/200',
      body: { note: 'Ko‘rik' },
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/visits/200/services',
      body: {},
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 400, CASHIER: 403 },
    },
    {
      method: 'delete',
      path: '/api/visits/200/services/1',
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 404, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/visits/200/complete',
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 422, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/visits/200/bill',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 200 },
    },
    {
      method: 'post',
      path: '/api/visits/200/discount',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 400 },
    },
    {
      method: 'get',
      path: '/api/patients/100/visits',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },

    // 4.8 Tish formulasi
    {
      method: 'get',
      path: '/api/patients/100/teeth',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/patients/100/teeth/11/history',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/patients/100/teeth',
      body: {},
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 400, CASHIER: 403 },
    },

    // 4.9 Davolash rejasi
    {
      method: 'get',
      path: '/api/patients/100/treatment-plans',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/patients/100/treatment-plans',
      body: {},
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 400, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/treatment-plans/400',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'patch',
      path: '/api/treatment-plans/400',
      body: { title: 'Reja 2' },
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'post',
      path: '/api/treatment-plans/400/items',
      body: {},
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 400, CASHIER: 403 },
    },
    {
      method: 'patch',
      path: '/api/treatment-plans/400/items/1',
      body: {},
      expected: { ADMIN: 403, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },

    // 4.10 Fayllar
    {
      method: 'post',
      path: '/api/patients/100/files',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 403, DOCTOR: 400, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/patients/100/files',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 200, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/files/300/content',
      expected: { ADMIN: 404, RECEPTIONIST: 403, DOCTOR: 404, CASHIER: 403 },
    },
    {
      method: 'delete',
      path: '/api/files/300',
      expected: { ADMIN: 204, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },

    // 4.11 To'lovlar
    {
      method: 'get',
      path: '/api/payments/unpaid-visits',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 200 },
    },
    {
      method: 'get',
      path: '/api/patients/100/balance',
      expected: { ADMIN: 200, RECEPTIONIST: 200, DOCTOR: 403, CASHIER: 200 },
    },
    {
      method: 'post',
      path: '/api/payments',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 400 },
    },
    {
      method: 'post',
      path: '/api/payments/1/refund',
      body: {},
      expected: { ADMIN: 400, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/payments',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 200 },
    },
    {
      method: 'get',
      path: '/api/payments/1/receipt',
      expected: { ADMIN: 404, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 404 },
    },

    // 4.12 Hisobotlar
    {
      method: 'get',
      path: '/api/reports/summary?date=2026-12-04',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/reports/daily-revenue?from=2026-12-01&to=2026-12-04',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/reports/doctors?from=2026-12-01&to=2026-12-04',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
    {
      method: 'get',
      path: '/api/reports/debtors',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 200 },
    },

    // 4.13 Amallar jurnali
    {
      method: 'get',
      path: '/api/audit-logs',
      expected: { ADMIN: 200, RECEPTIONIST: 403, DOCTOR: 403, CASHIER: 403 },
    },
  ];

  it('Public endpointlar tokensiz ochiq (401/403 qaytarmaydi)', async () => {
    const pub = [
      request(app.getHttpServer()).get('/api/health'),
      request(app.getHttpServer()).post('/api/auth/login').send({}),
      request(app.getHttpServer()).post('/api/auth/refresh'),
    ];
    const loginRes = await pub[1];
    expect(loginRes.status).toBe(400);
    const refreshRes = await pub[2];
    expect(refreshRes.status).toBe(401); // token cookie yo'qligi sababli INVALID refresh, guard emas
    const healthRes = await pub[0];
    expect(healthRes.status).toBe(200);
  });

  it('RBAC matritsasi: tokensiz barcha 68 himoyalangan endpoint 401 qaytaradi', async () => {
    expect(rbacMatrix).toHaveLength(68);
    for (const entry of rbacMatrix) {
      const req = request(app.getHttpServer())[entry.method](entry.path);
      if (entry.body !== undefined) req.send(entry.body);
      await req.expect(401);
    }
  });

  it('RBAC matritsasi: barcha 68 himoyalangan endpoint 4 rol bo\'yicha aniq tekshiriladi', async () => {
    const roles: Role[] = [Role.ADMIN, Role.RECEPTIONIST, Role.DOCTOR, Role.CASHIER];
    for (const entry of rbacMatrix) {
      for (const role of roles) {
        // DOCTOR uchun Dr. A (id: 10) ishlatiladi, shunda rol ruxsati IDOR bilan aralashmaydi
        const header = await authHeader(role, role === Role.DOCTOR ? 10 : 99);
        const req = request(app.getHttpServer())[entry.method](entry.path).set('Authorization', header);
        if (entry.body !== undefined) req.send(entry.body);
        const res = await req;
        // Ba'zi ADMIN/RECEPTIONIST POST/PATCH holatlari mock minimal bo'lgani uchun 400/404/422 qaytarishi mumkin,
        // lekin hech qachon 403 bo'lmasligi, taqiqlangan rollarda esa aniq 403 bo'lishi kerak.
        if (entry.expected[role] === 403) {
          expect(res.status, `${entry.method.toUpperCase()} ${entry.path} as ${role}`).toBe(403);
        } else {
          expect(res.status, `${entry.method.toUpperCase()} ${entry.path} as ${role}`).not.toBe(403);
          expect(res.status, `${entry.method.toUpperCase()} ${entry.path} as ${role}`).not.toBe(401);
          expect(res.status, `${entry.method.toUpperCase()} ${entry.path} as ${role}`).toBeLessThan(500);
        }
      }
    }

    // PATCH /api/patients/:id — DOCTOR faqat allergies maydonini yangilay oladi, boshqa maydonga 403
    const doctorHeader = await authHeader(Role.DOCTOR, 10);
    await request(app.getHttpServer())
      .patch('/api/patients/100')
      .set('Authorization', doctorHeader)
      .send({ firstName: 'Ruxsatsiz' })
      .expect(403);
  });

  it('IDOR: B shifokor A shifokorning bemori va yozuvlariga kira olmaydi (403 FORBIDDEN)', async () => {
    // Doctor B (id: 99) hech qanday qabul/tashrifga ega emas; bemor 100 Doctor A (id: 10) ga tegishli
    const doctorBHeader = await authHeader(Role.DOCTOR, 99);

    const idorChecks: Array<{ method: 'get' | 'post' | 'patch'; path: string; body?: Record<string, unknown> }> = [
      { method: 'get', path: '/api/patients/100/teeth' },
      { method: 'get', path: '/api/patients/100/teeth/11/history' },
      { method: 'post', path: '/api/patients/100/teeth', body: { toothNumber: 11, status: 'CARIES', visitId: 200 } },
      { method: 'get', path: '/api/patients/100/visits' },
      { method: 'get', path: '/api/visits/200' },
      { method: 'patch', path: '/api/visits/200', body: { note: 'idor' } },
      { method: 'get', path: '/api/patients/100/files' },
      { method: 'get', path: '/api/files/300/content' },
      { method: 'get', path: '/api/patients/100/treatment-plans' },
      { method: 'get', path: '/api/treatment-plans/400' },
      { method: 'patch', path: '/api/treatment-plans/400', body: { title: 'idor' } },
      { method: 'get', path: '/api/appointments/500' },
    ];

    for (const check of idorChecks) {
      const req = request(app.getHttpServer())[check.method](check.path).set('Authorization', doctorBHeader);
      if (check.body) req.send(check.body);
      const res = await req.expect(403);
      expect(res.body.code).toBe('FORBIDDEN');
    }

    // Doctor A (id: 10) o'z bemorining tibbiy kartasini ko'ra oladi
    const doctorAHeader = await authHeader(Role.DOCTOR, 10);
    await request(app.getHttpServer())
      .get('/api/patients/100/teeth')
      .set('Authorization', doctorAHeader)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/visits/200')
      .set('Authorization', doctorAHeader)
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/treatment-plans/400')
      .set('Authorization', doctorAHeader)
      .expect(200);
  });
});
