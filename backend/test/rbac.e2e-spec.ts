import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Controller, Get, type INestApplication } from '@nestjs/common';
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

  const cases: Array<[Role, string, number]> = [
    [Role.ADMIN, '/api/rbac-test/staff', 200],
    [Role.RECEPTIONIST, '/api/rbac-test/staff', 403],
    [Role.DOCTOR, '/api/rbac-test/staff', 403],
    [Role.CASHIER, '/api/rbac-test/staff', 403],
    [Role.ADMIN, '/api/rbac-test/signed-in', 200],
    [Role.RECEPTIONIST, '/api/rbac-test/signed-in', 200],
    [Role.DOCTOR, '/api/rbac-test/signed-in', 200],
    [Role.CASHIER, '/api/rbac-test/signed-in', 200],
    [Role.ADMIN, '/api/auth/me', 200],
    [Role.RECEPTIONIST, '/api/auth/me', 200],
    [Role.DOCTOR, '/api/auth/me', 200],
    [Role.CASHIER, '/api/auth/me', 200],
  ];

  it.each(cases)('%s %s -> %i', async (role, path, status) => {
    currentRole = role;
    isActive = true;
    mustChangePassword = false;
    await request(app.getHttpServer()).get(path)
      .set('Authorization', `Bearer ${await token()}`).expect(status);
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
    expect(response.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
  });
});
