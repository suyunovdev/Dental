import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { Role } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Ish jadvali va kreslolar ruxsatlari (api.md 4.3, e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentRole: Role = Role.ADMIN;
  const base = { username: 'u', passwordHash: 'x', phone: null, isActive: true, mustChangePassword: false, specialty: null, color: null, sharePercent: null };
  const prisma = {
    $connect: vi.fn(), $disconnect: vi.fn(), pool: { end: vi.fn() },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        where.id === 4 ? { ...base, id: 4, fullName: 'Dr', roles: [Role.DOCTOR] } : { ...base, id: 1, fullName: 'Me', roles: [currentRole] }),
    },
    doctorSchedule: {
      findMany: vi.fn(async () => [{ weekday: 1, startMinute: 540, endMinute: 1080 }]),
      deleteMany: vi.fn(async () => ({})), createMany: vi.fn(async () => ({})),
    },
    chair: {
      findMany: vi.fn(async () => [{ id: 1, name: 'Kreslo 1', isActive: true }]),
      findFirst: vi.fn(async () => null),
      create: vi.fn(async () => ({ id: 2, name: 'Kreslo 2', isActive: true })),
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
  const week = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, isWorking: weekday <= 5, startTime: weekday <= 5 ? '09:00' : null, endTime: weekday <= 5 ? '18:00' : null }));

  it("GET jadval — kassir ham ko'radi, doim 7 kun", async () => {
    const res = await request(app.getHttpServer()).get('/api/doctors/4/schedule').set('Authorization', await auth(Role.CASHIER)).expect(200);
    expect(res.body).toHaveLength(7);
    expect(res.body[0]).toEqual({ weekday: 1, isWorking: true, startTime: '09:00', endTime: '18:00' });
    expect(res.body[6]).toEqual({ weekday: 7, isWorking: false, startTime: null, endTime: null });
  });

  it("PUT jadval — faqat ADMIN", async () => {
    await request(app.getHttpServer()).put('/api/doctors/4/schedule').set('Authorization', await auth(Role.RECEPTIONIST)).send(week).expect(403);
    await request(app.getHttpServer()).put('/api/doctors/4/schedule').set('Authorization', await auth(Role.ADMIN)).send(week).expect(200);
  });

  it("PUT noto'g'ri vaqt formati → 400", async () => {
    const bad = week.map((d) => (d.weekday === 1 ? { ...d, startTime: '9:00' } : d));
    await request(app.getHttpServer()).put('/api/doctors/4/schedule').set('Authorization', await auth(Role.ADMIN)).send(bad).expect(400);
  });

  it("kreslolar: hamma ko'radi, qo'shish faqat ADMIN", async () => {
    await request(app.getHttpServer()).get('/api/chairs').set('Authorization', await auth(Role.DOCTOR)).expect(200);
    await request(app.getHttpServer()).post('/api/chairs').set('Authorization', await auth(Role.CASHIER)).send({ name: 'Kreslo 2' }).expect(403);
    await request(app.getHttpServer()).post('/api/chairs').set('Authorization', await auth(Role.ADMIN)).send({ name: 'Kreslo 2' }).expect(201);
  });
});
