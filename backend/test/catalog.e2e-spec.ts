import { afterAll, beforeAll, describe, it, vi } from 'vitest';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { Role } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Xizmatlar API ruxsatlari va validatsiya (api.md 4.5, e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentRole: Role = Role.ADMIN;
  const svc = { id: 2, categoryId: 1, code: 'T-02', name: 'Plomba', price: 350000, durationMin: 45, isActive: true, createdAt: new Date(), updatedAt: new Date(), category: { name: 'Terapiya' } };
  const prisma = {
    $connect: vi.fn(), $disconnect: vi.fn(), pool: { end: vi.fn() },
    user: { findUnique: vi.fn(async () => ({ id: 1, username: 'u', fullName: 'U', roles: [currentRole], isActive: true, mustChangePassword: false })) },
    serviceCategory: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null), findUnique: vi.fn(async () => ({ id: 1, isActive: true })) },
    service: {
      findMany: vi.fn(async () => [svc]), findFirst: vi.fn(async () => null),
      create: vi.fn(async () => svc),
    },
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

  it("ko'rish hamma rolga ochiq", async () => {
    for (const role of [Role.CASHIER, Role.DOCTOR, Role.RECEPTIONIST]) {
      await request(app.getHttpServer()).get('/api/catalog/services').set('Authorization', await auth(role)).expect(200);
      await request(app.getHttpServer()).get('/api/catalog/categories').set('Authorization', await auth(role)).expect(200);
    }
  });

  it("o'zgartirish faqat ADMIN", async () => {
    const body = { categoryId: 1, name: 'Yangi', price: 1000, durationMin: 30 };
    await request(app.getHttpServer()).post('/api/catalog/services').set('Authorization', await auth(Role.RECEPTIONIST)).send(body).expect(403);
    await request(app.getHttpServer()).post('/api/catalog/services').set('Authorization', await auth(Role.ADMIN)).send(body).expect(201);
  });

  it('validatsiya: kasr narx, manfiy narx, 5 ga karrali bo\'lmagan vaqt → 400', async () => {
    const a = await auth(Role.ADMIN);
    for (const bad of [{ price: 1000.5 }, { price: -1 }, { durationMin: 33 }, { durationMin: 250 }]) {
      await request(app.getHttpServer()).post('/api/catalog/services').set('Authorization', a).send({ categoryId: 1, name: 'X', price: 1000, ...bad }).expect(400);
    }
  });
});
