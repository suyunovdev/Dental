import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { AppException, ErrorCode } from '../common/errors.js';
import type { Paginated } from '../common/dto/pagination.dto.js';
import { Prisma, Role } from '../generated/prisma/client.js';
import type {
  DailyRevenueRowDto,
  DebtorRowDto,
  DebtorsQueryDto,
  DoctorReportRowDto,
  SummaryDto,
} from './dto/report.dto.js';

const MAX_DAYS = 366;
const n = (v: bigint | number | null | undefined) => Number(v ?? 0);
const DAY_MS = 86_400_000;

/**
 * api.md 4.12, TZ T-48/T-49 — hisobotlar. Hamma yig'indilar SQL'da (sikl emas).
 * Kun — klinika vaqt zonasidagi sana (CLINIC_TIMEZONE, standart Asia/Tashkent). Bazadagi vaqt — UTC (timestamp).
 */
@Injectable()
export class ReportsService {
  private readonly tz: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.tz = config.get<string>('CLINIC_TIMEZONE') ?? 'Asia/Tashkent';
  }

  /** Bugungi sana klinika vaqtida (YYYY-MM-DD) */
  today(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: this.tz }).format(
      new Date(),
    );
  }

  /** YYYY-MM-DD haqiqiy sana ekanini va davr chegarasini tekshiradi */
  assertRange(from: string, to: string) {
    const a = Date.parse(`${from}T00:00:00Z`);
    const b = Date.parse(`${to}T00:00:00Z`);
    if (
      Number.isNaN(a) ||
      Number.isNaN(b) ||
      new Date(a).toISOString().slice(0, 10) !== from ||
      new Date(b).toISOString().slice(0, 10) !== to
    ) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        "Sana noto'g'ri",
      );
    }
    if (a > b)
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        "'from' sanasi 'to' dan keyin bo'lmasin",
      );
    if ((b - a) / DAY_MS + 1 > MAX_DAYS) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        `Davr ${MAX_DAYS} kundan oshmasin`,
      );
    }
  }

  /** [from 00:00, to+1 00:00) klinika vaqtida → UTC timestamp chegaralari (indeks ishlatiladi) */
  private bounds(from: string, to: string) {
    const lo = Prisma.sql`((${from}::date)::timestamp AT TIME ZONE ${this.tz}) AT TIME ZONE 'UTC'`;
    const hi = Prisma.sql`((${to}::date + 1)::timestamp AT TIME ZONE ${this.tz}) AT TIME ZONE 'UTC'`;
    return { lo, hi };
  }

  async dailyRevenue(from: string, to: string): Promise<DailyRevenueRowDto[]> {
    this.assertRange(from, to);
    const { lo, hi } = this.bounds(from, to);
    const rows = await this.prisma.$queryRaw<
      {
        date: string;
        cash: bigint;
        card: bigint;
        transfer: bigint;
        refunds: bigint;
        cnt: bigint;
      }[]
    >`
      WITH days AS (
        SELECT generate_series(${from}::date, ${to}::date, interval '1 day')::date AS day
      ), p AS (
        SELECT ("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${this.tz})::date AS day, type::text AS type, method::text AS method, amount
        FROM "Payment" WHERE "createdAt" >= ${lo} AND "createdAt" < ${hi}
      )
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
        COALESCE(SUM(p.amount) FILTER (WHERE p.type = 'PAYMENT' AND p.method = 'CASH'), 0)::bigint AS cash,
        COALESCE(SUM(p.amount) FILTER (WHERE p.type = 'PAYMENT' AND p.method = 'CARD'), 0)::bigint AS card,
        COALESCE(SUM(p.amount) FILTER (WHERE p.type = 'PAYMENT' AND p.method = 'TRANSFER'), 0)::bigint AS transfer,
        COALESCE(SUM(p.amount) FILTER (WHERE p.type = 'REFUND'), 0)::bigint AS refunds,
        COUNT(p.amount) FILTER (WHERE p.type = 'PAYMENT')::bigint AS cnt
      FROM days d LEFT JOIN p ON p.day = d.day
      GROUP BY d.day ORDER BY d.day`;
    return rows.map((r) => {
      const cash = n(r.cash),
        card = n(r.card),
        transfer = n(r.transfer),
        refunds = n(r.refunds);
      return {
        date: r.date,
        cash,
        card,
        transfer,
        refunds,
        net: cash + card + transfer - refunds,
        paymentsCount: n(r.cnt),
      };
    });
  }

  async summary(date = this.today()): Promise<SummaryDto> {
    this.assertRange(date, date);
    const { lo, hi } = this.bounds(date, date);
    const [revenue] = await this.dailyRevenue(date, date);
    const [counts] = await this.prisma.$queryRaw<
      { visits: bigint; patients: bigint; debt: bigint }[]
    >`
      SELECT
        (SELECT COUNT(*) FROM "Visit" WHERE status = 'COMPLETED' AND "completedAt" >= ${lo} AND "completedAt" < ${hi}) AS visits,
        (SELECT COUNT(*) FROM "Patient" WHERE "createdAt" >= ${lo} AND "createdAt" < ${hi}) AS patients,
        (SELECT COALESCE(SUM(total), 0) FROM "Visit" WHERE status = 'COMPLETED')
          - (SELECT COALESCE(SUM(CASE WHEN p.type = 'PAYMENT' THEN p.amount ELSE -p.amount END), 0)
             FROM "Payment" p JOIN "Visit" v ON v.id = p."visitId" WHERE v.status = 'COMPLETED') AS debt`;
    const byStatus = await this.prisma.$queryRaw<
      { status: string; c: bigint }[]
    >`
      SELECT status::text AS status, COUNT(*) AS c FROM "Appointment"
      WHERE "startAt" >= ${lo} AND "startAt" < ${hi} GROUP BY status`;
    const appointments = {
      total: 0,
      SCHEDULED: 0,
      ARRIVED: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      CANCELLED: 0,
      NO_SHOW: 0,
    };
    for (const r of byStatus) {
      appointments[r.status as keyof typeof appointments] = n(r.c);
      appointments.total += n(r.c);
    }
    return {
      date,
      revenue: {
        cash: revenue.cash,
        card: revenue.card,
        transfer: revenue.transfer,
        refunds: revenue.refunds,
        net: revenue.net,
      },
      visitsCompleted: n(counts.visits),
      appointments,
      newPatients: n(counts.patients),
      totalDebt: n(counts.debt),
    };
  }

  /** Shifokor ulushi (arxitektura 7.4): hisoblangan — yakunlangan tashriflar, to'langan — davrdagi sof to'lovlar */
  async doctors(from: string, to: string): Promise<DoctorReportRowDto[]> {
    this.assertRange(from, to);
    const { lo, hi } = this.bounds(from, to);
    const billed = await this.prisma.$queryRaw<
      { doctorId: number; visits: bigint; billed: bigint; share: bigint }[]
    >`
      SELECT v."doctorId", COUNT(*) AS visits, COALESCE(SUM(v.total), 0)::bigint AS billed,
             COALESCE(SUM(FLOOR(v.total * COALESCE(v."doctorSharePercent", 0) / 100.0)), 0)::bigint AS share
      FROM "Visit" v
      WHERE v.status = 'COMPLETED' AND v."completedAt" >= ${lo} AND v."completedAt" < ${hi}
      GROUP BY v."doctorId"`;
    const collected = await this.prisma.$queryRaw<
      { doctorId: number; collected: bigint; share: bigint }[]
    >`
      SELECT v."doctorId",
             COALESCE(SUM(CASE WHEN p.type = 'PAYMENT' THEN p.amount ELSE -p.amount END), 0)::bigint AS collected,
             COALESCE(SUM(CASE WHEN p.type = 'PAYMENT' THEN 1 ELSE -1 END
                          * FLOOR(p.amount * COALESCE(v."doctorSharePercent", 0) / 100.0)), 0)::bigint AS share
      FROM "Payment" p JOIN "Visit" v ON v.id = p."visitId"
      WHERE p."createdAt" >= ${lo} AND p."createdAt" < ${hi}
      GROUP BY v."doctorId"`;
    const ids = new Set([
      ...billed.map((r) => r.doctorId),
      ...collected.map((r) => r.doctorId),
    ]);
    const doctors = await this.prisma.user.findMany({
      where: {
        OR: [
          { id: { in: [...ids] } },
          { roles: { has: Role.DOCTOR }, isActive: true },
        ],
      },
      select: { id: true, fullName: true, specialty: true, color: true },
      orderBy: { fullName: 'asc' },
    });
    const b = new Map(billed.map((r) => [r.doctorId, r]));
    const c = new Map(collected.map((r) => [r.doctorId, r]));
    return doctors
      .map((d) => ({
        doctor: d,
        visitsCount: n(b.get(d.id)?.visits),
        billed: n(b.get(d.id)?.billed),
        billedShare: n(b.get(d.id)?.share),
        collected: n(c.get(d.id)?.collected),
        collectedShare: n(c.get(d.id)?.share),
      }))
      .sort((x, y) => y.billed - x.billed || y.collected - x.collected);
  }

  /**
   * Qarzdorlar: qarz formulasi PaymentsService.getPatientBalance bilan bir xil —
   * Σ (COMPLETED tashrif.total − sof to'langan). Qarzi kattasi birinchi.
   */
  async debtors(
    q: DebtorsQueryDto,
    all = false,
  ): Promise<Paginated<DebtorRowDto>> {
    const min = q.minDebt ?? 1;
    const limit = all ? 10_000 : q.pageSize;
    const offset = all ? 0 : (q.page - 1) * q.pageSize;
    const rows = await this.prisma.$queryRaw<
      {
        patientId: number;
        debt: bigint;
        unpaid: number;
        oldest: Date;
        last: Date;
        cnt: number;
      }[]
    >`
      WITH vb AS (
        SELECT v.id, v."patientId", v."completedAt",
               v.total - COALESCE(SUM(CASE WHEN p.type = 'PAYMENT' THEN p.amount WHEN p.type = 'REFUND' THEN -p.amount END), 0) AS debt
        FROM "Visit" v LEFT JOIN "Payment" p ON p."visitId" = v.id
        WHERE v.status = 'COMPLETED'
        GROUP BY v.id
      ), pb AS (
        SELECT "patientId", SUM(debt)::bigint AS debt,
               (COUNT(*) FILTER (WHERE debt > 0))::int AS unpaid,
               MIN("completedAt") FILTER (WHERE debt > 0) AS oldest,
               MAX("completedAt") AS last
        FROM vb GROUP BY "patientId"
      )
      SELECT "patientId", debt, unpaid, oldest, last, (COUNT(*) OVER())::int AS cnt
      FROM pb WHERE debt > 0 AND debt >= ${min}
      ORDER BY debt DESC, "patientId" ASC
      LIMIT ${limit} OFFSET ${offset}`;
    const patients = await this.prisma.patient.findMany({
      where: { id: { in: rows.map((r) => r.patientId) } },
      select: {
        id: true,
        lastName: true,
        firstName: true,
        middleName: true,
        phone: true,
        birthDate: true,
      },
    });
    const byId = new Map(patients.map((p) => [p.id, p]));
    const items = rows.map((r) => {
      const p = byId.get(r.patientId)!;
      return {
        patient: {
          id: p.id,
          fullName: [p.lastName, p.firstName, p.middleName]
            .filter(Boolean)
            .join(' '),
          phone: p.phone,
          birthDate: p.birthDate?.toISOString().slice(0, 10) ?? null,
        },
        debt: n(r.debt),
        unpaidVisits: r.unpaid,
        oldestUnpaidAt: r.oldest.toISOString(),
        lastVisitAt: r.last.toISOString(),
      };
    });
    return {
      items,
      total: rows[0]?.cnt ?? 0,
      page: all ? 1 : q.page,
      pageSize: all ? items.length : q.pageSize,
    };
  }
}
