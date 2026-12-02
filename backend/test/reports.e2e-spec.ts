import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { Role } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter.js';

describe('Hisobotlar API (api.md 4.12, T-49, e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let roles: Role[] = [Role.ADMIN];
  const prisma = {
    $connect: vi.fn(),
    $disconnect: vi.fn(),
    pool: { end: vi.fn() },
    user: {
      findUnique: vi.fn(async () => ({
        id: 1,
        username: 'a',
        fullName: 'A',
        roles,
        isActive: true,
        mustChangePassword: false,
      })),
    },
    $queryRaw: vi.fn(async () => [
      {
        date: '2026-12-01',
        cash: 100000n,
        card: 50000n,
        transfer: 0n,
        refunds: 10000n,
        cnt: 2n,
      },
      {
        date: '2026-12-02',
        cash: 0n,
        card: 0n,
        transfer: 0n,
        refunds: 0n,
        cnt: 0n,
      },
    ]),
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
    return `Bearer ${await jwt.signAsync({ sub: 1, username: 'a' }, { secret: process.env.JWT_ACCESS_SECRET })}`;
  };

  it("kunlik tushum: net = naqd + karta + o'tkazma − qaytarish, to'lovsiz kun nol bilan", async () => {
    const res = await request(app.getHttpServer())
      .get('/api/reports/daily-revenue?from=2026-12-01&to=2026-12-02')
      .set('Authorization', await auth([Role.ADMIN]));
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      {
        date: '2026-12-01',
        cash: 100000,
        card: 50000,
        transfer: 0,
        refunds: 10000,
        net: 140000,
        paymentsCount: 2,
      },
      {
        date: '2026-12-02',
        cash: 0,
        card: 0,
        transfer: 0,
        refunds: 0,
        net: 0,
        paymentsCount: 0,
      },
    ]);
  });

  it('Excel: fayl nomi, pul ustuni son (matn emas), oxirida Jami qatori', async () => {
    const res = await request(app.getHttpServer())
      .get(
        '/api/reports/daily-revenue?from=2026-12-01&to=2026-12-02&format=xlsx',
      )
      .set('Authorization', await auth([Role.ADMIN]))
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="kunlik-tushum_2026-12-01_2026-12-02.xlsx"',
    );
    const wb = new ExcelJS.Workbook();
    const buf = res.body as Buffer;
    await wb.xlsx.load(
      buf.buffer.slice(
        buf.byteOffset,
        buf.byteOffset + buf.byteLength,
      ) as ArrayBuffer,
    );
    const ws = wb.getWorksheet('Kunlik tushum')!;
    expect(ws.getRow(3).getCell(1).value).toBe('Sana');
    expect(ws.getRow(4).getCell(2).value).toBe(100000);
    expect(ws.getColumn(2).numFmt).toBe('#,##0');
    expect(ws.getRow(6).getCell(1).value).toBe('Jami');
    expect(ws.getRow(6).getCell(6).value).toBe(140000);
  });

  it("noto'g'ri davr: from > to, 366 kundan uzun, noto'g'ri sana → 400", async () => {
    const a = await auth([Role.ADMIN]);
    for (const q of [
      'from=2026-12-05&to=2026-12-01',
      'from=2025-01-01&to=2026-03-01',
      'from=2026-02-30&to=2026-03-01',
      'from=01.12.2026&to=2026-12-02',
    ]) {
      await request(app.getHttpServer())
        .get(`/api/reports/daily-revenue?${q}`)
        .set('Authorization', a)
        .expect(400);
    }
  });

  it("rollar: kassir faqat qarzdorlarni ko'radi; shifokor hech narsani", async () => {
    const k = await auth([Role.CASHIER]);
    await request(app.getHttpServer())
      .get('/api/reports/summary')
      .set('Authorization', k)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/reports/doctors?from=2026-12-01&to=2026-12-02')
      .set('Authorization', k)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/reports/debtors')
      .set('Authorization', await auth([Role.DOCTOR]))
      .expect(403);
  });
});
