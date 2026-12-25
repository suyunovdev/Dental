import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import {
  capitalizeName,
  cleanSpace,
  parseCliArgs,
  runImport,
  type ImportPrismaClient,
} from './import-lib.js';
import { Role } from '../src/generated/prisma/client.js';

describe('T-61 import skripti', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'f2-import-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  function createMemoryPrisma(): ImportPrismaClient & {
    patients: Array<{ id: number; firstName: string; lastName: string; phone: string }>;
    categories: Array<{ id: number; name: string }>;
    services: Array<{ id: number; categoryId: number; name: string; code: string | null; price: number }>;
    users: Array<{ id: number; username: string; mustChangePassword: boolean }>;
  } {
    const patients: Array<{ id: number; firstName: string; lastName: string; phone: string }> = [];
    const categories: Array<{ id: number; name: string }> = [];
    const services: Array<{ id: number; categoryId: number; name: string; code: string | null; price: number }> = [];
    const users: Array<{ id: number; username: string; mustChangePassword: boolean }> = [];

    return {
      patients,
      categories,
      services,
      users,
      patient: {
        findMany: async () => patients,
        create: async ({ data }) => {
          const item = {
            id: patients.length + 1,
            firstName: data.firstName,
            lastName: data.lastName,
            phone: data.phone,
          };
          patients.push(item);
          return item;
        },
      },
      serviceCategory: {
        findMany: async () => categories,
        create: async ({ data }) => {
          const item = { id: categories.length + 1, name: data.name };
          categories.push(item);
          return item;
        },
      },
      service: {
        findMany: async () => services,
        create: async ({ data }) => {
          const item = {
            id: services.length + 1,
            categoryId: data.categoryId,
            name: data.name,
            code: data.code,
            price: data.price,
          };
          services.push(item);
          return item;
        },
      },
      user: {
        findMany: async () => users,
        create: async ({ data }) => {
          const item = {
            id: users.length + 1,
            username: data.username,
            mustChangePassword: data.mustChangePassword,
          };
          users.push(item);
          return item;
        },
      },
    };
  }

  it('capitalizeName va parseCliArgs to\'g\'ri ishlaydi', () => {
    expect(capitalizeName("  o'g'iloy   g'ayratova  ")).toBe("O'g'iloy G'ayratova");
    expect(parseCliArgs(['--type=patients', '--file=data.xlsx', '--dry-run'])).toEqual({
      type: 'patients',
      file: 'data.xlsx',
      dryRun: true,
      errorsFile: 'import-errors.csv',
    });
  });

  it('patients: dry-run yozmaydi, qayta ishga tushirish dublikat yaratmaydi va xatolar CSV ga yoziladi', async () => {
    const csvPath = join(dir, 'patients.csv');
    const errorsPath = join(dir, 'import-errors.csv');
    await writeFile(
      csvPath,
      [
        'firstName,lastName,phone,gender',
        '  jasur ,  aliyev ,90 123 45 67,MALE',
        'dilnoza,rahimova,+998 (90) 111-22-33,FEMALE',
        'xato,bemor,abc123,MALE',
      ].join('\n'),
      'utf8',
    );

    const prisma = createMemoryPrisma();

    // 1. Dry-run
    const dry = await runImport({
      type: 'patients',
      filePath: csvPath,
      dryRun: true,
      errorsFile: errorsPath,
      prisma,
    });
    expect(dry.newCount).toBe(2);
    expect(dry.existingCount).toBe(0);
    expect(dry.errorCount).toBe(1);
    expect(prisma.patients).toHaveLength(0);

    const errCsv = await readFile(errorsPath, 'utf8');
    expect(errCsv).toContain("Noto'g'ri telefon raqami");

    // 2. Haqiqiy import
    const first = await runImport({
      type: 'patients',
      filePath: csvPath,
      dryRun: false,
      errorsFile: errorsPath,
      prisma,
    });
    expect(first.newCount).toBe(2);
    expect(prisma.patients).toHaveLength(2);
    expect(prisma.patients[0]).toMatchObject({
      firstName: 'Jasur',
      lastName: 'Aliyev',
      phone: '+998901234567',
    });

    // 3. Ikkinchi marta ishga tushirish dublikat yaratmaydi
    const second = await runImport({
      type: 'patients',
      filePath: csvPath,
      dryRun: false,
      errorsFile: errorsPath,
      prisma,
    });
    expect(second.newCount).toBe(0);
    expect(second.existingCount).toBe(2);
    expect(prisma.patients).toHaveLength(2);
  });

  it('services: yangi toifa ochadi, dublikatni o\'tkazib yuboradi va manfiy narxni rad etadi', async () => {
    const csvPath = join(dir, 'services.csv');
    const errorsPath = join(dir, 'errors.csv');
    await writeFile(
      csvPath,
      [
        'toifa,nomi,narx,davomiylik,kod',
        'Terapiya,Karies davolash,350000,30,TH-01',
        'Terapiya,Xato narx,-100,30,TH-02',
      ].join('\n'),
      'utf8',
    );

    const prisma = createMemoryPrisma();
    const res = await runImport({
      type: 'services',
      filePath: csvPath,
      dryRun: false,
      errorsFile: errorsPath,
      prisma,
    });

    expect(res.newCount).toBe(1);
    expect(res.errorCount).toBe(1);
    expect(prisma.categories).toHaveLength(1);
    expect(prisma.services).toHaveLength(1);

    const rerun = await runImport({
      type: 'services',
      filePath: csvPath,
      dryRun: false,
      errorsFile: errorsPath,
      prisma,
    });
    expect(rerun.newCount).toBe(0);
    expect(rerun.existingCount).toBe(1);
  });

  it('staff: vaqtinchalik parol yaratadi, mustChangePassword=true qiladi va dublikat yaratmaydi', async () => {
    const csvPath = join(dir, 'staff.csv');
    const errorsPath = join(dir, 'errors.csv');
    await writeFile(
      csvPath,
      [
        'fullName,username,roles,phone,specialty,color,sharePercent',
        'dr jasur,Dr_Jasur,DOCTOR,901234567,Terapevt,#2F855A,35',
      ].join('\n'),
      'utf8',
    );

    const prisma = createMemoryPrisma();
    prisma.users.push({ id: 1, username: 'admin', mustChangePassword: false });

    const res = await runImport({
      type: 'staff',
      filePath: csvPath,
      dryRun: false,
      errorsFile: errorsPath,
      prisma,
    });

    expect(res.newCount).toBe(1);
    expect(res.credentials).toHaveLength(1);
    expect(res.credentials[0].username).toBe('dr_jasur');
    expect(res.credentials[0].tempPassword.length).toBeGreaterThanOrEqual(8);
    expect(prisma.users.find((u) => u.username === 'dr_jasur')?.mustChangePassword).toBe(true);
    expect(Role.DOCTOR).toBe('DOCTOR');
  });

  it('xlsx: haqiqiy Excel faylini dry-run va import rejimida o\'qiydi (richText va raqamli telefon bilan)', async () => {
    expect(cleanSpace({ richText: [{ text: '  Aliyev ' }, { text: 'Jasur ' }] })).toBe('Aliyev Jasur');

    const xlsxPath = join(dir, 'patients.xlsx');
    const errorsPath = join(dir, 'xlsx-errors.csv');
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Bemorlar');
    sheet.addRow(['ism', 'familiya', 'telefon', 'jins']);
    sheet.addRow([{ richText: [{ text: 'malika' }] }, 'karimova', 901234567, 'AYOL']);
    sheet.addRow(['', 'familiya', '901112233', 'ERKAK']);
    await wb.xlsx.writeFile(xlsxPath);

    const prisma = createMemoryPrisma();
    const dry = await runImport({
      type: 'patients',
      filePath: xlsxPath,
      dryRun: true,
      errorsFile: errorsPath,
      prisma,
    });

    expect(dry.totalRows).toBe(2);
    expect(dry.newCount).toBe(1);
    expect(dry.errorCount).toBe(1);
    expect(prisma.patients).toHaveLength(0);

    const real = await runImport({
      type: 'patients',
      filePath: xlsxPath,
      dryRun: false,
      errorsFile: errorsPath,
      prisma,
    });
    expect(real.newCount).toBe(1);
    expect(prisma.patients[0]).toMatchObject({
      firstName: 'Malika',
      lastName: 'Karimova',
      phone: '+998901234567',
    });

    const rerun = await runImport({
      type: 'patients',
      filePath: xlsxPath,
      dryRun: false,
      errorsFile: errorsPath,
      prisma,
    });
    expect(rerun.newCount).toBe(0);
    expect(rerun.existingCount).toBe(1);
  });

  it('samples: soxta namuna CSV fayllari dry-run, import va qayta importda to\'g\'ri ishlaydi', async () => {
    const samplesDir = join(process.cwd(), 'scripts', 'samples');
    const prisma = createMemoryPrisma();
    const cases = [
      { type: 'services' as const, file: 'services-sample.csv', total: 4, valid: 3, errors: 1 },
      { type: 'staff' as const, file: 'staff-sample.csv', total: 3, valid: 2, errors: 1 },
      { type: 'patients' as const, file: 'patients-sample.csv', total: 3, valid: 2, errors: 1 },
    ];

    for (const c of cases) {
      const filePath = join(samplesDir, c.file);
      const errPath = join(dir, `${c.type}-errors.csv`);

      const dry = await runImport({ type: c.type, filePath, dryRun: true, errorsFile: errPath, prisma });
      expect(dry).toMatchObject({ totalRows: c.total, newCount: c.valid, existingCount: 0, errorCount: c.errors });

      const first = await runImport({ type: c.type, filePath, dryRun: false, errorsFile: errPath, prisma });
      expect(first).toMatchObject({ totalRows: c.total, newCount: c.valid, existingCount: 0, errorCount: c.errors });

      const rerun = await runImport({ type: c.type, filePath, dryRun: false, errorsFile: errPath, prisma });
      expect(rerun).toMatchObject({ totalRows: c.total, newCount: 0, existingCount: c.valid, errorCount: c.errors });
    }
  });
});
