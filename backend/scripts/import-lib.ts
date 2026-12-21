import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import ExcelJS from 'exceljs';
import { hashPassword } from '../src/common/password.js';
import { normalizePhone } from '../src/common/phone.js';
import { Gender, Role } from '../src/generated/prisma/client.js';

export type ImportType = 'services' | 'staff' | 'patients';

/**
 * Klinika Excel/CSV fayli ustunlari mosligi (T-61).
 * Haqiqiy namuna fayl ustunlari boshqacha bo'lsa, shu obyektdagi nomlar yangilanadi.
 */
export const COLUMN_MAP = {
  services: {
    categoryName: ['categoryName', 'category', 'toifa', 'kategoriya'],
    name: ['name', 'serviceName', 'nomi', 'xizmat'],
    price: ['price', 'narx', 'narxi'],
    durationMin: ['durationMin', 'duration', 'davomiylik', 'daqiqa'],
    code: ['code', 'kod'],
  },
  staff: {
    fullName: ['fullName', 'fio', 'ism', 'name'],
    username: ['username', 'login'],
    roles: ['roles', 'role', 'rol', 'rollar'],
    phone: ['phone', 'telefon'],
    specialty: ['specialty', 'mutaxassislik'],
    color: ['color', 'rang'],
    sharePercent: ['sharePercent', 'share', 'ulush'],
  },
  patients: {
    firstName: ['firstName', 'ism'],
    lastName: ['lastName', 'familiya'],
    middleName: ['middleName', 'otasiningIsmi', 'sharif'],
    phone: ['phone', 'telefon'],
    phone2: ['phone2', 'telefon2'],
    birthDate: ['birthDate', 'tugilganSana', 'birth_date'],
    gender: ['gender', 'jins', 'jinsi'],
    address: ['address', 'manzil'],
    allergies: ['allergies', 'allergiya'],
    note: ['note', 'izoh'],
  },
} as const;

export interface ImportPrismaClient {
  serviceCategory: {
    findMany: () => Promise<Array<{ id: number; name: string }>>;
    create: (args: { data: { name: string; sortOrder: number } }) => Promise<{ id: number; name: string }>;
  };
  service: {
    findMany: () => Promise<Array<{ id: number; categoryId: number; name: string; code: string | null }>>;
    create: (args: {
      data: { categoryId: number; name: string; price: number; durationMin: number; code: string | null };
    }) => Promise<{ id: number }>;
  };
  user: {
    findMany: () => Promise<Array<{ id: number; username: string }>>;
    create: (args: {
      data: {
        fullName: string;
        username: string;
        passwordHash: string;
        roles: Role[];
        phone: string | null;
        specialty: string | null;
        color: string | null;
        sharePercent: number | null;
        mustChangePassword: boolean;
      };
    }) => Promise<{ id: number; username: string }>;
  };
  patient: {
    findMany: () => Promise<Array<{ id: number; firstName: string; lastName: string; phone: string }>>;
    create: (args: {
      data: {
        firstName: string;
        lastName: string;
        middleName: string | null;
        phone: string;
        phone2: string | null;
        birthDate: Date | null;
        gender: Gender | null;
        address: string | null;
        allergies: string | null;
        note: string | null;
      };
    }) => Promise<{ id: number }>;
  };
}

export interface RejectedRow {
  row: number;
  reason: string;
  raw: Record<string, string>;
}

export interface StaffCredential {
  username: string;
  tempPassword: string;
}

export interface ImportSummary {
  type: ImportType;
  dryRun: boolean;
  totalRows: number;
  newCount: number;
  existingCount: number;
  errorCount: number;
  errorsFile: string | null;
  credentials: StaffCredential[];
}

export interface CliArgs {
  type: ImportType;
  file: string;
  dryRun: boolean;
  errorsFile: string;
}

export function parseCliArgs(argv: string[]): CliArgs {
  let type: string | undefined;
  let file: string | undefined;
  let dryRun = false;
  let errorsFile = 'import-errors.csv';

  for (const arg of argv) {
    if (arg.startsWith('--type=')) {
      type = arg.slice('--type='.length).trim();
    } else if (arg.startsWith('--file=')) {
      file = arg.slice('--file='.length).trim();
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg.startsWith('--errors-file=')) {
      errorsFile = arg.slice('--errors-file='.length).trim() || 'import-errors.csv';
    }
  }

  if (type !== 'services' && type !== 'staff' && type !== 'patients') {
    throw new Error("Noto'g'ri yoki berilmagan --type (services | staff | patients bo'lishi kerak)");
  }
  if (!file) {
    throw new Error('--file=<yo\'l> parametri majburiy');
  }

  return { type, file, dryRun, errorsFile };
}

export function cleanSpace(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).replace(/\s+/g, ' ').trim();
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('richText' in obj && Array.isArray(obj.richText)) {
      const joined = obj.richText
        .map((part) => (part && typeof part === 'object' && 'text' in part ? String((part as { text: unknown }).text) : ''))
        .join('');
      return joined.replace(/\s+/g, ' ').trim();
    }
    if ('text' in obj && (typeof obj.text === 'string' || typeof obj.text === 'number')) {
      return String(obj.text).replace(/\s+/g, ' ').trim();
    }
    if ('result' in obj && obj.result !== undefined) {
      return cleanSpace(obj.result);
    }
    return '';
  }
  return '';
}

export function capitalizeName(value: string): string {
  const cleaned = cleanSpace(value);
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function pickField(
  row: Record<string, string>,
  aliases: readonly string[],
): string {
  const lowered = new Map<string, string>();
  for (const [key, val] of Object.entries(row)) {
    lowered.set(key.trim().toLowerCase(), val);
  }
  for (const alias of aliases) {
    const found = lowered.get(alias.toLowerCase());
    if (found !== undefined) {
      return found;
    }
  }
  return '';
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export async function readTabularFile(
  filePath: string,
): Promise<Array<{ rowNumber: number; data: Record<string, string> }>> {
  const ext = extname(filePath).toLowerCase();

  if (ext === '.csv') {
    const content = await readFile(filePath, 'utf8');
    const lines = content
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .filter((line) => line.trim() !== '');
    if (lines.length < 2) return [];

    const headers = parseCsvLine(lines[0]).map((h) => cleanSpace(h));
    const rows: Array<{ rowNumber: number; data: Record<string, string> }> = [];
    for (let i = 1; i < lines.length; i++) {
      const cells = parseCsvLine(lines[i]);
      const record: Record<string, string> = {};
      headers.forEach((h, idx) => {
        if (h) record[h] = cleanSpace(cells[idx] ?? '');
      });
      if (Object.values(record).some((v) => v !== '')) {
        rows.push({ rowNumber: i + 1, data: record });
      }
    }
    return rows;
  }

  if (ext === '.xlsx') {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(filePath);
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];

    const headers: string[] = [];
    const headerRow = sheet.getRow(1);
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      headers[colNumber] = cleanSpace(cell.value);
    });

    const rows: Array<{ rowNumber: number; data: Record<string, string> }> = [];
    for (let r = 2; r <= sheet.rowCount; r++) {
      const excelRow = sheet.getRow(r);
      const record: Record<string, string> = {};
      for (let c = 1; c < headers.length; c++) {
        const key = headers[c];
        if (!key) continue;
        record[key] = cleanSpace(excelRow.getCell(c).value);
      }
      if (Object.values(record).some((v) => v !== '')) {
        rows.push({ rowNumber: r, data: record });
      }
    }
    return rows;
  }

  throw new Error(`Qo'llab-quvvatlanmaydigan fayl kengaytmasi: ${ext || '(yo\'q)'}. Faqat .xlsx yoki .csv`);
}

function csvEscape(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function writeErrorsCsv(path: string, rejected: RejectedRow[]): Promise<void> {
  const lines = ['row,reason,raw'];
  for (const item of rejected) {
    lines.push(
      [csvEscape(item.row), csvEscape(item.reason), csvEscape(JSON.stringify(item.raw))].join(','),
    );
  }
  await writeFile(path, `${lines.join('\n')}\n`, 'utf8');
}

function generateTempPassword(): string {
  return `F2!${randomBytes(6).toString('base64url')}`;
}

export async function runImport(params: {
  type: ImportType;
  filePath: string;
  dryRun: boolean;
  errorsFile: string;
  prisma: ImportPrismaClient;
}): Promise<ImportSummary> {
  const { type, filePath, dryRun, errorsFile, prisma } = params;
  const rows = await readTabularFile(filePath);
  const rejected: RejectedRow[] = [];
  const credentials: StaffCredential[] = [];
  let newCount = 0;
  let existingCount = 0;

  if (type === 'patients') {
    const existingPatients = await prisma.patient.findMany();
    const seen = new Set(
      existingPatients.map(
        (p) => `${p.phone}|${p.firstName.trim().toLowerCase()}|${p.lastName.trim().toLowerCase()}`,
      ),
    );

    for (const { rowNumber, data } of rows) {
      const firstName = capitalizeName(pickField(data, COLUMN_MAP.patients.firstName));
      const lastName = capitalizeName(pickField(data, COLUMN_MAP.patients.lastName));
      const middleNameRaw = pickField(data, COLUMN_MAP.patients.middleName);
      const middleName = middleNameRaw ? capitalizeName(middleNameRaw) : null;
      const phoneRaw = pickField(data, COLUMN_MAP.patients.phone);
      const phone = normalizePhone(phoneRaw);

      if (!firstName || !lastName) {
        rejected.push({ row: rowNumber, reason: 'Ism yoki familiya bo\'sh', raw: data });
        continue;
      }
      if (!phone) {
        rejected.push({ row: rowNumber, reason: `Noto'g'ri telefon raqami: ${phoneRaw}`, raw: data });
        continue;
      }

      const phone2Raw = pickField(data, COLUMN_MAP.patients.phone2);
      const phone2 = phone2Raw ? normalizePhone(phone2Raw) : null;
      if (phone2Raw && !phone2) {
        rejected.push({ row: rowNumber, reason: `Noto'g'ri qo'shimcha telefon: ${phone2Raw}`, raw: data });
        continue;
      }

      const birthRaw = pickField(data, COLUMN_MAP.patients.birthDate);
      let birthDate: Date | null = null;
      if (birthRaw) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(birthRaw)) {
          rejected.push({ row: rowNumber, reason: `Tug'ilgan sana YYYY-MM-DD formatida emas: ${birthRaw}`, raw: data });
          continue;
        }
        const parsed = new Date(`${birthRaw}T00:00:00.000Z`);
        if (Number.isNaN(parsed.getTime())) {
          rejected.push({ row: rowNumber, reason: `Noto'g'ri sana: ${birthRaw}`, raw: data });
          continue;
        }
        birthDate = parsed;
      }

      const genderRaw = pickField(data, COLUMN_MAP.patients.gender).toUpperCase();
      let gender: Gender | null = null;
      if (genderRaw) {
        if (genderRaw === 'MALE' || genderRaw === 'ERKAK' || genderRaw === 'M') {
          gender = Gender.MALE;
        } else if (genderRaw === 'FEMALE' || genderRaw === 'AYOL' || genderRaw === 'F') {
          gender = Gender.FEMALE;
        } else {
          rejected.push({ row: rowNumber, reason: `Noto'g'ri jins: ${genderRaw}`, raw: data });
          continue;
        }
      }

      const key = `${phone}|${firstName.toLowerCase()}|${lastName.toLowerCase()}`;
      if (seen.has(key)) {
        existingCount++;
        continue;
      }
      seen.add(key);

      if (!dryRun) {
        await prisma.patient.create({
          data: {
            firstName,
            lastName,
            middleName,
            phone,
            phone2,
            birthDate,
            gender,
            address: pickField(data, COLUMN_MAP.patients.address) || null,
            allergies: pickField(data, COLUMN_MAP.patients.allergies) || null,
            note: pickField(data, COLUMN_MAP.patients.note) || null,
          },
        });
      }
      newCount++;
    }
  } else if (type === 'services') {
    const existingCategories = await prisma.serviceCategory.findMany();
    const categoriesByName = new Map<string, number>();
    let nextSortOrder = existingCategories.length + 1;
    let tempCategoryId = -1;
    for (const c of existingCategories) {
      categoriesByName.set(c.name.trim().toLowerCase(), c.id);
    }

    const existingServices = await prisma.service.findMany();
    const seenServices = new Set(
      existingServices.map((s) => `${s.categoryId}|${s.name.trim().toLowerCase()}`),
    );
    const seenCodes = new Set(
      existingServices.map((s) => s.code).filter((c): c is string => Boolean(c)),
    );

    for (const { rowNumber, data } of rows) {
      const categoryName = cleanSpace(pickField(data, COLUMN_MAP.services.categoryName));
      const serviceName = cleanSpace(pickField(data, COLUMN_MAP.services.name));
      const priceRaw = cleanSpace(pickField(data, COLUMN_MAP.services.price)).replace(/\s+/g, '');
      const durationRaw = cleanSpace(pickField(data, COLUMN_MAP.services.durationMin));
      const code = cleanSpace(pickField(data, COLUMN_MAP.services.code)) || null;

      if (!categoryName || !serviceName) {
        rejected.push({ row: rowNumber, reason: 'Toifa yoki xizmat nomi bo\'sh', raw: data });
        continue;
      }

      const price = Number(priceRaw);
      if (!priceRaw || !Number.isInteger(price) || price < 0) {
        rejected.push({ row: rowNumber, reason: `Narx manfiy bo'lmagan butun son bo'lishi kerak: ${priceRaw}`, raw: data });
        continue;
      }

      let durationMin = 30;
      if (durationRaw) {
        durationMin = Number(durationRaw);
        if (!Number.isInteger(durationMin) || durationMin < 5 || durationMin > 240 || durationMin % 5 !== 0) {
          rejected.push({
            row: rowNumber,
            reason: `Davomiylik 5..240 oraliqda 5 ga karrali bo'lishi kerak: ${durationRaw}`,
            raw: data,
          });
          continue;
        }
      }

      let categoryId = categoriesByName.get(categoryName.toLowerCase());
      if (categoryId === undefined) {
        if (dryRun) {
          categoryId = tempCategoryId--;
        } else {
          const createdCat = await prisma.serviceCategory.create({
            data: { name: categoryName, sortOrder: nextSortOrder++ },
          });
          categoryId = createdCat.id;
        }
        categoriesByName.set(categoryName.toLowerCase(), categoryId);
      }

      const svcKey = `${categoryId}|${serviceName.toLowerCase()}`;
      if (seenServices.has(svcKey)) {
        existingCount++;
        continue;
      }

      if (code && seenCodes.has(code)) {
        rejected.push({ row: rowNumber, reason: `Takroriy xizmat kodi: ${code}`, raw: data });
        continue;
      }

      seenServices.add(svcKey);
      if (code) seenCodes.add(code);

      if (!dryRun) {
        await prisma.service.create({
          data: {
            categoryId,
            name: serviceName,
            price,
            durationMin,
            code,
          },
        });
      }
      newCount++;
    }
  } else {
    const existingUsers = await prisma.user.findMany();
    const seenUsernames = new Set(existingUsers.map((u) => u.username.toLowerCase()));
    const validRoles = new Set<string>(Object.values(Role));

    for (const { rowNumber, data } of rows) {
      const fullName = capitalizeName(pickField(data, COLUMN_MAP.staff.fullName));
      const username = cleanSpace(pickField(data, COLUMN_MAP.staff.username)).toLowerCase();
      const rolesRaw = cleanSpace(pickField(data, COLUMN_MAP.staff.roles));
      const phoneRaw = cleanSpace(pickField(data, COLUMN_MAP.staff.phone));
      const specialty = cleanSpace(pickField(data, COLUMN_MAP.staff.specialty)) || null;
      const color = cleanSpace(pickField(data, COLUMN_MAP.staff.color)) || null;
      const shareRaw = cleanSpace(pickField(data, COLUMN_MAP.staff.sharePercent));

      if (!fullName || !username) {
        rejected.push({ row: rowNumber, reason: 'fullName yoki username bo\'sh', raw: data });
        continue;
      }
      if (!/^[a-z0-9._]{3,32}$/.test(username)) {
        rejected.push({ row: rowNumber, reason: `Noto'g'ri username (3-32 belgi, a-z 0-9 . _): ${username}`, raw: data });
        continue;
      }

      const roles = [
        ...new Set(
          rolesRaw
            .split(/[,;|]/)
            .map((r) => r.trim().toUpperCase())
            .filter(Boolean),
        ),
      ];
      if (roles.length === 0 || roles.some((r) => !validRoles.has(r))) {
        rejected.push({ row: rowNumber, reason: `Noto'g'ri rollar: ${rolesRaw}`, raw: data });
        continue;
      }

      const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
      if (phoneRaw && !phone) {
        rejected.push({ row: rowNumber, reason: `Noto'g'ri telefon raqami: ${phoneRaw}`, raw: data });
        continue;
      }

      if (color && !/^#[0-9A-Fa-f]{6}$/.test(color)) {
        rejected.push({ row: rowNumber, reason: `Noto'g'ri rang (#RRGGBB): ${color}`, raw: data });
        continue;
      }

      let sharePercent: number | null = null;
      if (shareRaw) {
        const parsedShare = Number(shareRaw);
        if (!Number.isInteger(parsedShare) || parsedShare < 0 || parsedShare > 100) {
          rejected.push({ row: rowNumber, reason: `Ulush 0..100 butun son bo'lishi kerak: ${shareRaw}`, raw: data });
          continue;
        }
        sharePercent = parsedShare;
      }

      if (seenUsernames.has(username)) {
        existingCount++;
        continue;
      }
      seenUsernames.add(username);

      const isDoctor = roles.includes(Role.DOCTOR);
      if (!dryRun) {
        const tempPassword = generateTempPassword();
        const passwordHash = await hashPassword(tempPassword);
        await prisma.user.create({
          data: {
            fullName,
            username,
            passwordHash,
            roles: roles as Role[],
            phone,
            specialty: isDoctor ? specialty : null,
            color: isDoctor ? color : null,
            sharePercent: isDoctor ? sharePercent : null,
            mustChangePassword: true,
          },
        });
        credentials.push({ username, tempPassword });
      }
      newCount++;
    }
  }

  let writtenErrorsFile: string | null = null;
  if (rejected.length > 0) {
    await writeErrorsCsv(errorsFile, rejected);
    writtenErrorsFile = errorsFile;
  }

  return {
    type,
    dryRun,
    totalRows: rows.length,
    newCount,
    existingCount,
    errorCount: rejected.length,
    errorsFile: writtenErrorsFile,
    credentials,
  };
}
