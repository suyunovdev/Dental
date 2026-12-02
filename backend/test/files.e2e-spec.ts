import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { rm } from 'node:fs/promises';

// ConfigModule.forRoot import paytida env o'qiydi — shuning uchun hoisted
const uploadDir = vi.hoisted(() => {
  const dir = `${process.env.TMPDIR ?? '/tmp'}/f2-files-e2e-${process.pid}`;
  process.env.UPLOAD_DIR = dir;
  process.env.MAX_UPLOAD_MB = '1';
  return dir;
});

import { Role } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter.js';

describe('Fayllar API (api.md 4.10, T-40, e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentRoles: Role[] = [Role.DOCTOR];
  let stored: Record<string, unknown> | null = null;
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    Buffer.alloc(100, 1),
  ]);

  const prisma = {
    $connect: vi.fn(),
    $disconnect: vi.fn(),
    pool: { end: vi.fn() },
    user: {
      findUnique: vi.fn(async () => ({
        id: 7,
        username: 'd',
        fullName: 'Dr',
        roles: currentRoles,
        isActive: true,
        mustChangePassword: false,
      })),
    },
    // o'z bemori: 3 (qabul bor), 4 — boshqa shifokorniki
    appointment: {
      findFirst: vi.fn(async ({ where }: { where: { patientId: number } }) =>
        where.patientId === 3 ? { id: 1 } : null,
      ),
    },
    visit: {
      findFirst: vi.fn(async () => null),
      findUnique: vi.fn(async () => null),
    },
    patientFile: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        stored = { id: 11, ...data, createdAt: new Date(), deletedAt: null };
        return { ...stored, uploadedBy: { id: 7, fullName: 'Dr' } };
      }),
      findUnique: vi.fn(async () => stored),
      findMany: vi.fn(async () => []),
    },
    auditLog: { create: vi.fn(async () => ({})) },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prisma)),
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
    await rm(uploadDir, { recursive: true, force: true });
  });

  const auth = async (roles: Role[]) => {
    currentRoles = roles;
    return `Bearer ${await jwt.signAsync({ sub: 7, username: 'd' }, { secret: process.env.JWT_ACCESS_SECRET })}`;
  };

  it('.jpg deb nomlangan .exe → 415 FILE_TYPE_NOT_ALLOWED', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/patients/3/files')
      .set('Authorization', await auth([Role.DOCTOR]))
      .field('kind', 'XRAY')
      .attach('file', Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'latin1'), {
        filename: 'rentgen.jpg',
        contentType: 'image/jpeg',
      });
    expect(res.status, JSON.stringify(res.body)).toBe(415);
    expect(res.body.code).toBe('FILE_TYPE_NOT_ALLOWED');
  });

  it('limitdan katta → 413 FILE_TOO_LARGE', async () => {
    const big = Buffer.concat([jpeg, Buffer.alloc(1024 * 1024 + 10)]);
    const res = await request(app.getHttpServer())
      .post('/api/patients/3/files')
      .set('Authorization', await auth([Role.DOCTOR]))
      .field('kind', 'XRAY')
      .attach('file', big, {
        filename: 'katta.jpg',
        contentType: 'image/jpeg',
      });
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('FILE_TOO_LARGE');
  });

  it('boshqa shifokorning bemori → 403; kassirga yopiq → 403', async () => {
    await request(app.getHttpServer())
      .post('/api/patients/4/files')
      .set('Authorization', await auth([Role.DOCTOR]))
      .field('kind', 'PHOTO')
      .attach('file', jpeg, { filename: 'a.jpg' })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/patients/3/files')
      .set('Authorization', await auth([Role.CASHIER]))
      .expect(403);
  });

  it("yuklash: tur ichidan aniqlanadi, yo'l qismi olib tashlanadi, diskdagi nomda foydalanuvchi matni yo'q; berishda xavfsiz sarlavhalar", async () => {
    const a = await auth([Role.DOCTOR]);
    const up = await request(app.getHttpServer())
      .post('/api/patients/3/files')
      .set('Authorization', a)
      .field('kind', 'XRAY')
      .field('note', 'Panorama')
      .attach('file', jpeg, {
        filename: '../../evil name.png',
        contentType: 'text/html',
      });
    expect(up.status).toBe(201);
    expect(up.body).toMatchObject({
      mimeType: 'image/jpeg',
      originalName: 'evil name.png',
      kind: 'XRAY',
      note: 'Panorama',
    });
    expect(stored?.storageKey).toMatch(/^patients\/3\/[0-9a-f-]{36}\.jpg$/);

    const res = await request(app.getHttpServer())
      .get('/api/files/11/content')
      .set('Authorization', a)
      .buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.headers['content-disposition']).toMatch(
      /^inline; filename\*=UTF-8''/,
    );
    expect(Buffer.compare(res.body as Buffer, jpeg)).toBe(0);
  });

  it("o'chirish faqat ADMIN", async () => {
    await request(app.getHttpServer())
      .delete('/api/files/11')
      .set('Authorization', await auth([Role.DOCTOR]))
      .expect(403);
  });
});
