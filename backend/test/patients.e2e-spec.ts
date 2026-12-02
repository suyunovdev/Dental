import { afterAll, beforeAll, describe, it, vi } from 'vitest';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { Role } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Bemorlar API ruxsatlari (api.md 4.4, e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentRole: Role = Role.ADMIN;
  const prisma = {
    $connect: vi.fn(), $disconnect: vi.fn(), pool: { end: vi.fn() },
    $transaction: vi.fn(async (arg: unknown) => (Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: unknown) => unknown)(prisma))),
    user: { findUnique: vi.fn(async () => ({ id: 1, username: 'u', fullName: 'U', roles: [currentRole], isActive: true, mustChangePassword: false })) },
    patient: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0), findFirst: vi.fn(async () => null) },
    auditLog: { create: vi.fn(async () => ({})) },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(PrismaService).useValue(prisma).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    jwt = app.get(JwtService);
  });
  afterAll(async () => { await app.close(); });

  const auth = async (role: Role) => {
    currentRole = role;
    return `Bearer ${await jwt.signAsync({ sub: 1, username: 'u' }, { secret: process.env.JWT_ACCESS_SECRET })}`;
  };

  it("ro'yxat hamma rolga ochiq; arxiv faqat ADMIN", async () => {
    for (const role of [Role.CASHIER, Role.DOCTOR, Role.RECEPTIONIST, Role.ADMIN]) {
      await request(app.getHttpServer()).get('/api/patients').set('Authorization', await auth(role)).expect(200);
    }
    await request(app.getHttpServer()).get('/api/patients?archived=true').set('Authorization', await auth(Role.RECEPTIONIST)).expect(403);
  });

  it("yaratish va check-phone — ADMIN, RECEPTIONIST; shifokor va kassir 403", async () => {
    const body = { firstName: 'Ali', lastName: 'Valiyev', phone: '90 123 45 67' };
    for (const role of [Role.DOCTOR, Role.CASHIER]) {
      await request(app.getHttpServer()).post('/api/patients').set('Authorization', await auth(role)).send(body).expect(403);
      await request(app.getHttpServer()).get('/api/patients/check-phone?phone=901234567').set('Authorization', await auth(role)).expect(403);
    }
  });

  it('arxivlash faqat ADMIN', async () => {
    await request(app.getHttpServer()).post('/api/patients/1/archive').set('Authorization', await auth(Role.RECEPTIONIST)).expect(403);
  });

  it('kassir bemorni tahrirlay olmaydi', async () => {
    await request(app.getHttpServer()).patch('/api/patients/1').set('Authorization', await auth(Role.CASHIER)).send({ allergies: 'x' }).expect(403);
  });
});
