import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Controller, Get, Post, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { Role } from '../src/generated/prisma/client.js';
import { Roles } from '../src/common/decorators/roles.decorator.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

@Controller('rbac-test')
class RbacTestController {
  @Get('staff')
  @Roles(Role.ADMIN)
  staff() { return { ok: true }; }

  @Post('staff')
  @Roles(Role.ADMIN)
  createStaff() { return { ok: true }; }

  @Get('signed-in')
  signedIn() { return { ok: true }; }
}

describe('RBAC ruxsatlar jadvali (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentRole: Role = Role.ADMIN;
  let isActive = true;
  let mustChangePassword = false;
  const prisma = {
    $connect: vi.fn(), $disconnect: vi.fn(), pool: { end: vi.fn() },
    user: { findUnique: vi.fn(async () => ({
      id: 1, username: 'test', fullName: 'Test User', roles: [currentRole],
      isActive, mustChangePassword,
    })) },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule], controllers: [RbacTestController],
    }).overrideProvider(PrismaService).useValue(prisma).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => { await app.close(); });

  const token = async () => jwt.signAsync(
    { sub: 1, username: 'test' },
    { secret: process.env.JWT_ACCESS_SECRET },
  );

  const cases: Array<['GET' | 'POST', string, Role, number]> = [
    ['GET', '/api/rbac-test/staff', Role.ADMIN, 200],
    ['GET', '/api/rbac-test/staff', Role.RECEPTIONIST, 403],
    ['GET', '/api/rbac-test/staff', Role.DOCTOR, 403],
    ['GET', '/api/rbac-test/staff', Role.CASHIER, 403],
    ['POST', '/api/rbac-test/staff', Role.ADMIN, 201],
    ['POST', '/api/rbac-test/staff', Role.RECEPTIONIST, 403],
    ['POST', '/api/rbac-test/staff', Role.DOCTOR, 403],
    ['POST', '/api/rbac-test/staff', Role.CASHIER, 403],
    ['GET', '/api/rbac-test/signed-in', Role.ADMIN, 200],
    ['GET', '/api/rbac-test/signed-in', Role.RECEPTIONIST, 200],
    ['GET', '/api/rbac-test/signed-in', Role.DOCTOR, 200],
    ['GET', '/api/rbac-test/signed-in', Role.CASHIER, 200],
    ['GET', '/api/auth/me', Role.ADMIN, 200],
    ['GET', '/api/auth/me', Role.RECEPTIONIST, 200],
    ['GET', '/api/auth/me', Role.DOCTOR, 200],
    ['GET', '/api/auth/me', Role.CASHIER, 200],
  ];

  it.each(cases)('%s %s %s -> %i', async (method, path, role, status) => {
    currentRole = role;
    isActive = true;
    mustChangePassword = false;
    const call = method === 'GET'
      ? request(app.getHttpServer()).get(path)
      : request(app.getHttpServer()).post(path);
    const response = await call.set('Authorization', `Bearer ${await token()}`).expect(status);
    if (status === 403) {
      expect(response.body).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    }
  });

  it('tokensiz 401, bloklangan xodim 403', async () => {
    await request(app.getHttpServer()).get('/api/rbac-test/signed-in').expect(401);
    isActive = false;
    await request(app.getHttpServer()).get('/api/rbac-test/signed-in')
      .set('Authorization', `Bearer ${await token()}`).expect(403);
  });

  it('majburiy parol almashtirish barcha boshqa yo‘llarni 403 qiladi', async () => {
    isActive = true;
    mustChangePassword = true;
    const response = await request(app.getHttpServer()).get('/api/rbac-test/signed-in')
      .set('Authorization', `Bearer ${await token()}`).expect(403);
    expect(response.body).toMatchObject({ statusCode: 403, code: 'PASSWORD_CHANGE_REQUIRED' });
  });
});
