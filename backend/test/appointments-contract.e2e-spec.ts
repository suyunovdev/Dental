import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('T-28 qabul API kontrakti', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const prisma = {
      $connect: vi.fn(), $disconnect: vi.fn(), pool: { end: vi.fn() },
    };
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService).useValue(prisma).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => { await app.close(); });

  it('oltita endpoint Swagger hujjatida mavjud', () => {
    const document = SwaggerModule.createDocument(app, { openapi: '3.0.0', info: { title: 'test', version: '1' } });
    const routes: Array<[string, string]> = [
      ['/api/appointments', 'get'],
      ['/api/appointments', 'post'],
      ['/api/appointments/{id}', 'get'],
      ['/api/appointments/{id}', 'patch'],
      ['/api/appointments/{id}/status', 'post'],
      ['/api/patients/{id}/appointments', 'get'],
    ];
    for (const [path, method] of routes) {
      expect(document.paths[path]?.[method as 'get']).toBeDefined();
    }
    expect(document.components?.schemas?.CreateAppointmentDto).toBeDefined();
    expect(document.components?.schemas?.AppointmentDto).toBeDefined();
  });

  it('tokensiz qabul endpointi 401 qaytaradi', async () => {
    await request(app.getHttpServer()).get('/api/appointments?from=2026-12-03T00:00:00Z&to=2026-12-04T00:00:00Z').expect(401);
  });
});
