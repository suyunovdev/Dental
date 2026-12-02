import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { Role } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter.js';

describe("To'lovlar API (api.md 4.11, T-47, e2e)", () => {
  let app: INestApplication;
  let jwt: JwtService;
  let roles: Role[] = [Role.CASHIER];
  const saved: Record<string, unknown>[] = [];
  const patient = {
    id: 5,
    lastName: 'Valiyev',
    firstName: 'Ali',
    middleName: null,
    phone: '+998901112233',
    birthDate: null,
  };
  const tx = {
    $queryRaw: vi.fn(async () => [
      {
        id: 10,
        status: 'COMPLETED',
        total: 500000,
        subtotal: 500000,
        patientId: 5,
      },
    ]),
    payment: {
      groupBy: vi.fn(async () =>
        saved.length
          ? [
              {
                type: 'PAYMENT',
                _sum: {
                  amount: saved.reduce((s, p) => s + (p.amount as number), 0),
                },
              },
            ]
          : [],
      ),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const p = {
          id: saved.length + 1,
          refundOfId: null,
          reason: null,
          createdAt: new Date(),
          ...data,
          patient,
          cashier: { id: 3, fullName: 'Kassir' },
        };
        saved.push(p);
        return p;
      }),
    },
    auditLog: { create: vi.fn(async () => ({})) },
  };
  const prisma = {
    $connect: vi.fn(),
    $disconnect: vi.fn(),
    pool: { end: vi.fn() },
    user: {
      findUnique: vi.fn(async () => ({
        id: 3,
        username: 'k',
        fullName: 'Kassir',
        roles,
        isActive: true,
        mustChangePassword: false,
      })),
    },
    payment: {
      findUnique: vi.fn(
        async ({ where }: { where: { clientRequestId?: string } }) =>
          saved.find((p) => p.clientRequestId === where.clientRequestId) ??
          null,
      ),
    },
    auditLog: { create: vi.fn(async () => ({})) },
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
    jwt = app.get(JwtService);
  });
  afterAll(async () => {
    await app.close();
  });

  const auth = async (r: Role[]) => {
    roles = r;
    return `Bearer ${await jwt.signAsync({ sub: 3, username: 'k' }, { secret: process.env.JWT_ACCESS_SECRET })}`;
  };
  const body = { visitId: 10, amount: 200000, method: 'CASH' };

  it("Idempotency-Key'siz → 400", async () => {
    await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', await auth([Role.CASHIER]))
      .send(body)
      .expect(400);
  });

  it("bir xil kalit bilan ikki so'rov → bitta to'lov (201, keyin 200)", async () => {
    const a = await auth([Role.CASHIER]);
    const first = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', a)
      .set('Idempotency-Key', 'k-1')
      .send(body);
    const second = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', a)
      .set('Idempotency-Key', 'k-1')
      .send(body);
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    expect(saved).toHaveLength(1);
  });

  it('qarzdan katta summa → 422 PAYMENT_EXCEEDS_DEBT', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', await auth([Role.CASHIER]))
      .set('Idempotency-Key', 'k-2')
      .send({ ...body, amount: 300001 });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('PAYMENT_EXCEEDS_DEBT');
  });

  it("kassir qaytarish qila olmaydi → 403; registrator to'lov qabul qilmaydi → 403", async () => {
    await request(app.getHttpServer())
      .post('/api/payments/1/refund')
      .set('Authorization', await auth([Role.CASHIER]))
      .send({ amount: 1, reason: 'Xato' })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', await auth([Role.RECEPTIONIST]))
      .set('Idempotency-Key', 'k-3')
      .send(body)
      .expect(403);
  });

  it("validatsiya: manfiy/kasr summa, noma'lum usul → 400", async () => {
    const a = await auth([Role.CASHIER]);
    for (const bad of [
      { amount: -1 },
      { amount: 100.5 },
      { method: 'CRYPTO' },
    ]) {
      await request(app.getHttpServer())
        .post('/api/payments')
        .set('Authorization', a)
        .set('Idempotency-Key', 'k-4')
        .send({ ...body, ...bad })
        .expect(400);
    }
  });
});
