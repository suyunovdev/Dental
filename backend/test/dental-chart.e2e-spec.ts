import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { Role, ToothStatus } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { DentalChartService } from '../src/dental-chart/dental-chart.service.js';

describe('T-37 tish formulasi ruxsatlar jadvali (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentRole: Role = Role.ADMIN;
  const prisma = {
    $connect: vi.fn(), $disconnect: vi.fn(), pool: { end: vi.fn() },
    user: { findUnique: vi.fn(async () => ({ id: 1, username: 'test', fullName: 'Test User',
      roles: [currentRole], isActive: true, mustChangePassword: false })) },
  };
  const chart = {
    current: vi.fn(async () => []), history: vi.fn(async () => []),
    create: vi.fn(async () => ({ id: 1, toothNumber: 11, status: ToothStatus.CARIES })),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue(prisma)
      .overrideProvider(DentalChartService).useValue(chart).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => { await app.close(); });

  const cases: Array<['GET' | 'POST', string, Role, number]> = [
    ['GET', '/api/patients/3/teeth', Role.ADMIN, 200],
    ['GET', '/api/patients/3/teeth', Role.DOCTOR, 200],
    ['GET', '/api/patients/3/teeth', Role.RECEPTIONIST, 403],
    ['GET', '/api/patients/3/teeth', Role.CASHIER, 403],
    ['GET', '/api/patients/3/teeth/11/history', Role.ADMIN, 200],
    ['GET', '/api/patients/3/teeth/11/history', Role.DOCTOR, 200],
    ['GET', '/api/patients/3/teeth/11/history', Role.RECEPTIONIST, 403],
    ['GET', '/api/patients/3/teeth/11/history', Role.CASHIER, 403],
    ['POST', '/api/patients/3/teeth', Role.ADMIN, 403],
    ['POST', '/api/patients/3/teeth', Role.DOCTOR, 201],
    ['POST', '/api/patients/3/teeth', Role.RECEPTIONIST, 403],
    ['POST', '/api/patients/3/teeth', Role.CASHIER, 403],
  ];

  it.each(cases)('%s %s %s -> %i', async (method, path, role, status) => {
    currentRole = role;
    const token = await jwt.signAsync({ sub: 1, username: 'test' }, { secret: process.env.JWT_ACCESS_SECRET });
    const call = method === 'GET' ? request(app.getHttpServer()).get(path)
      : request(app.getHttpServer()).post(path).send({ toothNumber: 11, status: ToothStatus.CARIES, visitId: 5 });
    const response = await call.set('Authorization', `Bearer ${token}`).expect(status);
    if (status === 403) expect(response.body).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('tokensiz 401', async () => {
    await request(app.getHttpServer()).get('/api/patients/3/teeth').expect(401);
  });
});
