import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppointmentStatus, Role } from '../src/generated/prisma/client.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { tashkentDay, tashkentWeekdayAndMinute } from '../src/appointments/appointment-time.js';

interface StoredAppointment {
  id: number;
  patientId: number;
  doctorId: number;
  chairId: number | null;
  startAt: Date;
  endAt: Date;
  status: AppointmentStatus;
  note: string | null;
  cancelReason: string | null;
  arrivedAt: Date | null;
  reminderSentAt: Date | null;
  createdById: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Toshkent vaqti bo'yicha (UTC+5) berilgan kun siljishi va soat/daqiqa uchun UTC Date qaytaradi.
 */
function tashkentDateAt(dayOffset: number, hour: number, minute = 0): Date {
  const baseDay = tashkentDay(new Date());
  const d = new Date(`${baseDay}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dayOffset);
  // Toshkent = UTC+5
  d.setUTCHours(hour - 5, minute, 0, 0);
  return d;
}

describe('Qabul moduli API (T-35, e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentActor: { id: number; roles: Role[] } = { id: 1, roles: [Role.RECEPTIONIST] };
  let appointments: StoredAppointment[] = [];
  let nextId = 1;

  const users = new Map<number, {
    id: number;
    fullName: string;
    username: string;
    passwordHash: string;
    phone: string | null;
    roles: Role[];
    isActive: boolean;
    mustChangePassword: boolean;
    specialty: string | null;
    color: string | null;
    sharePercent: number | null;
  }>([
    [1, { id: 1, fullName: 'Registrator', username: 'receptionist', passwordHash: 'x', phone: null, roles: [Role.RECEPTIONIST], isActive: true, mustChangePassword: false, specialty: null, color: null, sharePercent: null }],
    [2, { id: 2, fullName: 'Admin', username: 'admin', passwordHash: 'x', phone: null, roles: [Role.ADMIN], isActive: true, mustChangePassword: false, specialty: null, color: null, sharePercent: null }],
    [3, { id: 3, fullName: 'Kassir', username: 'cashier', passwordHash: 'x', phone: null, roles: [Role.CASHIER], isActive: true, mustChangePassword: false, specialty: null, color: null, sharePercent: null }],
    [10, { id: 10, fullName: 'Dr. Jasur', username: 'dr_jasur', passwordHash: 'x', phone: null, roles: [Role.DOCTOR], isActive: true, mustChangePassword: false, specialty: 'Terapevt', color: '#2B6CB0', sharePercent: 30 }],
    [11, { id: 11, fullName: 'Dr. Nodira', username: 'dr_nodira', passwordHash: 'x', phone: null, roles: [Role.DOCTOR], isActive: true, mustChangePassword: false, specialty: 'Ortoped', color: '#2F855A', sharePercent: 35 }],
  ]);

  const patientRecord = {
    id: 1,
    firstName: 'Dilnoza',
    lastName: 'Rahimova',
    middleName: null,
    phone: '+998901112233',
    birthDate: null,
    isArchived: false,
  };

  const chairsMap = new Map<number, { id: number; name: string; isActive: boolean }>([
    [1, { id: 1, name: 'Kreslo 1', isActive: true }],
    [2, { id: 2, name: 'Kreslo 2', isActive: true }],
  ]);

  const hydrate = (row: StoredAppointment) => {
    const doc = users.get(row.doctorId)!;
    return {
      ...row,
      patient: patientRecord,
      doctor: doc,
      chair: row.chairId ? (chairsMap.get(row.chairId) ?? null) : null,
      visit: null,
    };
  };

  const matchesConflictWhere = (row: StoredAppointment, where: Record<string, unknown>): boolean => {
    if (where.doctorId !== undefined && row.doctorId !== where.doctorId) return false;
    if (where.chairId !== undefined && row.chairId !== where.chairId) return false;
    const statusFilter = where.status as { in?: AppointmentStatus[] } | undefined;
    if (statusFilter?.in && !statusFilter.in.includes(row.status)) return false;
    const idFilter = where.id as { not?: number } | undefined;
    if (idFilter?.not !== undefined && row.id === idFilter.not) return false;
    const startFilter = where.startAt as { lt?: Date } | undefined;
    const endFilter = where.endAt as { gt?: Date } | undefined;
    if (startFilter?.lt && !(row.startAt < startFilter.lt)) return false;
    if (endFilter?.gt && !(row.endAt > endFilter.gt)) return false;
    return true;
  };

  const prisma = {
    $connect: vi.fn(),
    $disconnect: vi.fn(),
    pool: { end: vi.fn() },
    $transaction: vi.fn(async (arg: unknown) =>
      Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: unknown) => unknown)(prisma)),
    user: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) => {
        if (where.id === currentActor.id) {
          const base = users.get(where.id) ?? users.get(1)!;
          return { ...base, roles: currentActor.roles };
        }
        return users.get(where.id) ?? null;
      }),
    },
    patient: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        where.id === patientRecord.id ? patientRecord : null),
    },
    chair: {
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) =>
        chairsMap.get(where.id) ?? null),
    },
    doctorSchedule: {
      // 7-kun (yakshanba) dam olish kuni, 1..6 kunlar 09:00–18:00 (540–1080)
      findUnique: vi.fn(async ({ where }: { where: { doctorId_weekday: { doctorId: number; weekday: number } } }) => {
        const { weekday } = where.doctorId_weekday;
        if (weekday === 7) return null;
        return { weekday, startMinute: 540, endMinute: 1080 };
      }),
    },
    appointment: {
      findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) =>
        appointments
          .filter((row) => {
            if (where.patientId !== undefined && row.patientId !== where.patientId) return false;
            if (where.doctorId !== undefined && row.doctorId !== where.doctorId) return false;
            if (where.chairId !== undefined && row.chairId !== where.chairId) return false;
            if (where.status !== undefined && row.status !== where.status) return false;
            const range = where.startAt as { gte?: Date; lte?: Date } | undefined;
            if (range?.gte && row.startAt < range.gte) return false;
            if (range?.lte && row.startAt > range.lte) return false;
            return true;
          })
          .map(hydrate)),
      findUnique: vi.fn(async ({ where }: { where: { id: number } }) => {
        const found = appointments.find((row) => row.id === where.id);
        return found ? hydrate(found) : null;
      }),
      findFirst: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const found = appointments.find((row) => matchesConflictWhere(row, where));
        return found ? { id: found.id, startAt: found.startAt, endAt: found.endAt } : null;
      }),
      create: vi.fn(async ({ data }: { data: Partial<StoredAppointment> & { patientId: number; doctorId: number; startAt: Date; endAt: Date; createdById: number } }) => {
        const row: StoredAppointment = {
          id: nextId++,
          patientId: data.patientId,
          doctorId: data.doctorId,
          chairId: data.chairId ?? null,
          startAt: data.startAt,
          endAt: data.endAt,
          status: data.status ?? AppointmentStatus.SCHEDULED,
          note: data.note ?? null,
          cancelReason: data.cancelReason ?? null,
          arrivedAt: data.arrivedAt ?? null,
          reminderSentAt: data.reminderSentAt ?? null,
          createdById: data.createdById,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        appointments.push(row);
        return hydrate(row);
      }),
      update: vi.fn(async ({ where, data }: { where: { id: number }; data: Partial<StoredAppointment> }) => {
        const idx = appointments.findIndex((row) => row.id === where.id);
        const updated = { ...appointments[idx], ...data, updatedAt: new Date() };
        appointments[idx] = updated;
        return hydrate(updated);
      }),
    },
    auditLog: {
      create: vi.fn(async () => ({})),
    },
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    appointments = [];
    nextId = 1;
    vi.clearAllMocks();
  });

  const auth = async (id: number, roles: Role[]) => {
    currentActor = { id, roles };
    const username = users.get(id)?.username ?? 'u';
    return `Bearer ${await jwt.signAsync({ sub: id, username }, { secret: process.env.JWT_ACCESS_SECRET })}`;
  };

  /** Keyingi ish kunini (yakshanba bo'lmagan kun offsetini) topadi */
  const nextWorkingDayOffset = (minOffset = 1): number => {
    let offset = minOffset;
    while (tashkentWeekdayAndMinute(tashkentDateAt(offset, 10)).weekday === 7) {
      offset++;
    }
    return offset;
  };

  const nextSundayOffset = (): number => {
    let offset = 1;
    while (tashkentWeekdayAndMinute(tashkentDateAt(offset, 10)).weekday !== 7) {
      offset++;
    }
    return offset;
  };

  it('TC-APT-001 & TC-APT-002: qabul yaratish va tegib turgan chegaralar (10:00–10:30 va 10:30–11:00)', async () => {
    const token = await auth(1, [Role.RECEPTIONIST]);
    const day = nextWorkingDayOffset(1);

    const first = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', token)
      .send({
        patientId: 1,
        doctorId: 10,
        chairId: 1,
        startAt: tashkentDateAt(day, 10, 0).toISOString(),
        endAt: tashkentDateAt(day, 10, 30).toISOString(),
      })
      .expect(201);

    expect(first.body.status).toBe(AppointmentStatus.SCHEDULED);
    expect(first.body.startAt).toBe(tashkentDateAt(day, 10, 0).toISOString());

    // Tegib turgan oraliq: 10:30–11:00 ruxsat etilishi kerak
    await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', token)
      .send({
        patientId: 1,
        doctorId: 10,
        chairId: 1,
        startAt: tashkentDateAt(day, 10, 30).toISOString(),
        endAt: tashkentDateAt(day, 11, 0).toISOString(),
      })
      .expect(201);
  });

  it('TC-APT-003 & TC-APT-004: shifokor va kreslo to‘qnashuvi 409 qaytaradi', async () => {
    const token = await auth(1, [Role.RECEPTIONIST]);
    const day = nextWorkingDayOffset(1);

    await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', token)
      .send({
        patientId: 1,
        doctorId: 10,
        chairId: 1,
        startAt: tashkentDateAt(day, 10, 0).toISOString(),
        endAt: tashkentDateAt(day, 10, 30).toISOString(),
      })
      .expect(201);

    // Bir shifokor, boshqa kreslo, ustma-ust vaqt → APPOINTMENT_DOCTOR_CONFLICT
    const docConflict = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', token)
      .send({
        patientId: 1,
        doctorId: 10,
        chairId: 2,
        startAt: tashkentDateAt(day, 10, 15).toISOString(),
        endAt: tashkentDateAt(day, 10, 45).toISOString(),
      })
      .expect(409);

    expect(docConflict.body.code).toBe('APPOINTMENT_DOCTOR_CONFLICT');
    expect(docConflict.body.message).toBe('Shifokor bu vaqtda band');
    expect(docConflict.body.details.conflictWith).toBeDefined();

    // Boshqa shifokor, bir xil kreslo, bir vaqt → APPOINTMENT_CHAIR_CONFLICT
    const chairConflict = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', token)
      .send({
        patientId: 1,
        doctorId: 11,
        chairId: 1,
        startAt: tashkentDateAt(day, 10, 0).toISOString(),
        endAt: tashkentDateAt(day, 10, 30).toISOString(),
      })
      .expect(409);

    expect(chairConflict.body.code).toBe('APPOINTMENT_CHAIR_CONFLICT');
    expect(chairConflict.body.message).toBe('Kreslo bu vaqtda band');
  });

  it('TC-APT-005: ish vaqtidan tashqari (08:30, 17:45–18:15, dam olish kuni) → 422 OUTSIDE_WORKING_HOURS', async () => {
    const token = await auth(1, [Role.RECEPTIONIST]);
    const workDay = nextWorkingDayOffset(1);
    const sunday = nextSundayOffset();

    const cases: Array<[number, number, number, number, number]> = [
      [workDay, 8, 30, 9, 0],
      [workDay, 17, 45, 18, 15],
      [sunday, 10, 0, 10, 30],
    ];

    for (const [day, sh, sm, eh, em] of cases) {
      const res = await request(app.getHttpServer())
        .post('/api/appointments')
        .set('Authorization', token)
        .send({
          patientId: 1,
          doctorId: 10,
          startAt: tashkentDateAt(day, sh, sm).toISOString(),
          endAt: tashkentDateAt(day, eh, em).toISOString(),
        })
        .expect(422);
      expect(res.body.code).toBe('OUTSIDE_WORKING_HOURS');
    }
  });

  it('TC-APT-007: bekor qilingan qabul joyiga qayta yozish mumkin', async () => {
    const token = await auth(1, [Role.RECEPTIONIST]);
    const day = nextWorkingDayOffset(1);

    const created = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', token)
      .send({
        patientId: 1,
        doctorId: 10,
        chairId: 1,
        startAt: tashkentDateAt(day, 14, 0).toISOString(),
        endAt: tashkentDateAt(day, 14, 30).toISOString(),
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/appointments/${created.body.id}/status`)
      .set('Authorization', token)
      .send({ status: AppointmentStatus.CANCELLED, reason: 'Bemor kelolmaydi' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', token)
      .send({
        patientId: 1,
        doctorId: 10,
        chairId: 1,
        startAt: tashkentDateAt(day, 14, 0).toISOString(),
        endAt: tashkentDateAt(day, 14, 30).toISOString(),
      })
      .expect(201);
  });

  it('TC-APT-008: status o‘tishlari va taqiqlangan holatlar (422)', async () => {
    const token = await auth(1, [Role.RECEPTIONIST]);

    // Bugungi kunda qabul (Toshkent yakshanba bo'lsa ham mock jadvaldan o'tish uchun keyingi ish kuni emas, bugun ish kuniga tekshiramiz)
    const todayWeekday = tashkentWeekdayAndMinute(new Date()).weekday;
    if (todayWeekday !== 7) {
      const created = await request(app.getHttpServer())
        .post('/api/appointments')
        .set('Authorization', token)
        .send({
          patientId: 1,
          doctorId: 10,
          startAt: tashkentDateAt(0, 12, 0).toISOString(),
          endAt: tashkentDateAt(0, 12, 30).toISOString(),
        })
        .expect(201);

      const arrived = await request(app.getHttpServer())
        .post(`/api/appointments/${created.body.id}/status`)
        .set('Authorization', token)
        .send({ status: AppointmentStatus.ARRIVED })
        .expect(200);
      expect(arrived.body.status).toBe(AppointmentStatus.ARRIVED);
      expect(arrived.body.arrivedAt).toBeTruthy();

      const reverted = await request(app.getHttpServer())
        .post(`/api/appointments/${created.body.id}/status`)
        .set('Authorization', token)
        .send({ status: AppointmentStatus.SCHEDULED })
        .expect(200);
      expect(reverted.body.arrivedAt).toBeNull();

      // /status orqali IN_PROGRESS ga ruxsat yo'q
      await request(app.getHttpServer())
        .post(`/api/appointments/${created.body.id}/status`)
        .set('Authorization', token)
        .send({ status: AppointmentStatus.IN_PROGRESS })
        .expect(422);

      // Sababsiz bekor qilish → 422
      await request(app.getHttpServer())
        .post(`/api/appointments/${created.body.id}/status`)
        .set('Authorization', token)
        .send({ status: AppointmentStatus.CANCELLED, reason: '   ' })
        .expect(422);
    } else {
      // Yakshanba bo'lsa ertangi qabulda sababsiz bekor qilish va IN_PROGRESS ni tekshiramiz
      const day = nextWorkingDayOffset(1);
      const created = await request(app.getHttpServer())
        .post('/api/appointments')
        .set('Authorization', token)
        .send({
          patientId: 1,
          doctorId: 10,
          startAt: tashkentDateAt(day, 12, 0).toISOString(),
          endAt: tashkentDateAt(day, 12, 30).toISOString(),
        })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/appointments/${created.body.id}/status`)
        .set('Authorization', token)
        .send({ status: AppointmentStatus.IN_PROGRESS })
        .expect(422);

      await request(app.getHttpServer())
        .post(`/api/appointments/${created.body.id}/status`)
        .set('Authorization', token)
        .send({ status: AppointmentStatus.CANCELLED })
        .expect(422);
    }
  });

  it('TC-APT-011 & TC-APT-012: DOCTOR faqat o‘z qabullarini ko‘radi; CASHIER hamma joyda 403', async () => {
    const recToken = await auth(1, [Role.RECEPTIONIST]);
    const day = nextWorkingDayOffset(1);

    const apt10 = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', recToken)
      .send({
        patientId: 1,
        doctorId: 10,
        startAt: tashkentDateAt(day, 10, 0).toISOString(),
        endAt: tashkentDateAt(day, 10, 30).toISOString(),
      })
      .expect(201);

    const apt11 = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', recToken)
      .send({
        patientId: 1,
        doctorId: 11,
        startAt: tashkentDateAt(day, 10, 0).toISOString(),
        endAt: tashkentDateAt(day, 10, 30).toISOString(),
      })
      .expect(201);

    // DOCTOR (id=10)
    const docToken = await auth(10, [Role.DOCTOR]);
    const from = tashkentDateAt(day, 0, 0).toISOString();
    const to = tashkentDateAt(day, 23, 59).toISOString();
    const docList = await request(app.getHttpServer())
      .get(`/api/appointments?from=${from}&to=${to}&doctorId=11`)
      .set('Authorization', docToken)
      .expect(200);

    expect(docList.body).toHaveLength(1);
    expect(docList.body[0].doctor.id).toBe(10);

    await request(app.getHttpServer()).get(`/api/appointments/${apt10.body.id}`).set('Authorization', docToken).expect(200);
    await request(app.getHttpServer()).get(`/api/appointments/${apt11.body.id}`).set('Authorization', docToken).expect(403);
    await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', docToken)
      .send({
        patientId: 1,
        doctorId: 10,
        startAt: tashkentDateAt(day, 11, 0).toISOString(),
        endAt: tashkentDateAt(day, 11, 30).toISOString(),
      })
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/appointments/${apt10.body.id}`)
      .set('Authorization', docToken)
      .send({ note: 'Shifokor ko‘chira olmaydi' })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/appointments/${apt10.body.id}/status`)
      .set('Authorization', docToken)
      .send({ status: AppointmentStatus.CANCELLED, reason: 'x' })
      .expect(403);

    // CASHIER (id=3)
    const cashierToken = await auth(3, [Role.CASHIER]);
    await request(app.getHttpServer()).get(`/api/appointments?from=${from}&to=${to}`).set('Authorization', cashierToken).expect(403);
    await request(app.getHttpServer()).get(`/api/appointments/${apt10.body.id}`).set('Authorization', cashierToken).expect(403);
    await request(app.getHttpServer()).get('/api/patients/1/appointments').set('Authorization', cashierToken).expect(403);
    await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', cashierToken)
      .send({
        patientId: 1,
        doctorId: 10,
        startAt: tashkentDateAt(day, 11, 0).toISOString(),
        endAt: tashkentDateAt(day, 11, 30).toISOString(),
      })
      .expect(403);
  });

  it('TC-APT-013 & TC-APT-014: vaqt validatsiyasi va ko‘chirishda reminderSentAt tozalanishi', async () => {
    const token = await auth(1, [Role.RECEPTIONIST]);
    const day1 = nextWorkingDayOffset(1);
    const day2 = nextWorkingDayOffset(day1 + 1);

    // 12 daqiqalik davomiylik → 422
    await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', token)
      .send({
        patientId: 1,
        doctorId: 10,
        startAt: tashkentDateAt(day1, 10, 0).toISOString(),
        endAt: tashkentDateAt(day1, 10, 12).toISOString(),
      })
      .expect(422);

    // 32 kunlik oraliq → 400
    await request(app.getHttpServer())
      .get('/api/appointments?from=2026-12-01T00:00:00Z&to=2027-01-05T00:00:00Z')
      .set('Authorization', token)
      .expect(400);

    const created = await request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', token)
      .send({
        patientId: 1,
        doctorId: 10,
        startAt: tashkentDateAt(day1, 10, 0).toISOString(),
        endAt: tashkentDateAt(day1, 10, 30).toISOString(),
      })
      .expect(201);

    // Eslatma yuborilgan deb belgilab, boshqa kunga ko'chiramiz
    appointments[0].reminderSentAt = new Date();
    await request(app.getHttpServer())
      .patch(`/api/appointments/${created.body.id}`)
      .set('Authorization', token)
      .send({
        startAt: tashkentDateAt(day2, 11, 0).toISOString(),
        endAt: tashkentDateAt(day2, 11, 30).toISOString(),
      })
      .expect(200);

    expect(appointments[0].reminderSentAt).toBeNull();

    // COMPLETED qabulni ko'chirib bo'lmaydi
    appointments[0].status = AppointmentStatus.COMPLETED;
    await request(app.getHttpServer())
      .patch(`/api/appointments/${created.body.id}`)
      .set('Authorization', token)
      .send({ note: 'kechikkan tahrir' })
      .expect(422);
  });
});
