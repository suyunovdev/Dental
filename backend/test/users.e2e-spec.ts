import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { Role } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Xodimlar API ruxsatlari (api.md 4.2, e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentRole: Role = Role.ADMIN;
  const me = () => ({
    id: 1, username: 'test', fullName: 'Test', roles: [currentRole], isActive: true,
    mustChangePassword: false, passwordHash: 'x', phone: null, specialty: null, color: null,
    sharePercent: null, createdAt: new Date(), updatedAt: new Date(),
  });
  const prisma = {
    $connect: vi.fn(), $disconnect: vi.fn(), pool: { end: vi.fn() },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    user: {
      findUnique: vi.fn(async () => me()),
      findMany: vi.fn(async () => [me()]),
      count: vi.fn(async () => 1),
      update: vi.fn(async () => ({ ...me(), id: 2, roles: [Role.CASHIER], isActive: false })),
    },
    refreshToken: { updateMany: vi.fn(async () => ({ count: 0 })) },
    auditLog: { create: vi.fn(async () => ({})) },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue(prisma).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => { await app.close(); });

  const auth = async () => `Bearer ${await jwt.signAsync({ sub: 1, username: 'test' }, { secret: process.env.JWT_ACCESS_SECRET })}`;

  it.each([
    [Role.ADMIN, 200],
    [Role.RECEPTIONIST, 403],
    [Role.DOCTOR, 403],
    [Role.CASHIER, 403],
  ])('GET /api/users — %s → %i', async (role, status) => {
    currentRole = role;
    const res = await request(app.getHttpServer()).get('/api/users').set('Authorization', await auth()).expect(status);
    if (status === 200) {
      expect(res.body).toMatchObject({ total: 1, page: 1, pageSize: 20 });
      expect(res.body.items[0]).not.toHaveProperty('passwordHash');
    }
  });

  it("CASHIER boshqaning parolini tiklay olmaydi va bloklay olmaydi", async () => {
    currentRole = Role.CASHIER;
    const a = await auth();
    await request(app.getHttpServer()).post('/api/users/2/reset-password').set('Authorization', a).send({ newPassword: '12345678' }).expect(403);
    await request(app.getHttpServer()).post('/api/users/2/block').set('Authorization', a).expect(403);
  });

  it('GET /api/doctors — hamma kirgan xodim', async () => {
    currentRole = Role.CASHIER;
    await request(app.getHttpServer()).get('/api/doctors').set('Authorization', await auth()).expect(200);
  });

  it('ADMIN: block — POST va 200; DELETE yo\'q', async () => {
    currentRole = Role.ADMIN;
    const a = await auth();
    const res = await request(app.getHttpServer()).post('/api/users/2/block').set('Authorization', a).expect(200);
    expect(res.body.isActive).toBe(false);
    await request(app.getHttpServer()).delete('/api/users/2').set('Authorization', a).expect(404);
  });

  it('tokensiz 401', async () => {
    await request(app.getHttpServer()).get('/api/users').expect(401);
  });
});
