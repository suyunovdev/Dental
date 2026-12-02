import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AppException, ErrorCode } from '../common/errors.js';
import type { Paginated } from '../common/dto/pagination.dto.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import {
  PaymentType,
  Prisma,
  Role,
  VisitStatus,
} from '../generated/prisma/client.js';
import type {
  CreatePaymentDto,
  DiscountDto,
  PatientBalanceDto,
  PaymentDto,
  PaymentListDto,
  PaymentListQueryDto,
  ReceiptDto,
  RefundDto,
  UnpaidQueryDto,
  UnpaidVisitDto,
  VisitBalanceDto,
  VisitBillDto,
} from './dto/payment.dto.js';

type Tx = Prisma.TransactionClient;
type PersonName = {
  lastName: string;
  firstName: string;
  middleName: string | null;
};
const fullName = (p: PersonName) =>
  [p.lastName, p.firstName, p.middleName].filter(Boolean).join(' ');

const patientSelect = {
  id: true,
  lastName: true,
  firstName: true,
  middleName: true,
  phone: true,
  birthDate: true,
} as const;
const doctorSelect = {
  id: true,
  fullName: true,
  specialty: true,
  color: true,
} as const;
const paymentInclude = {
  patient: { select: patientSelect },
  cashier: { select: { id: true, fullName: true } },
} as const satisfies Prisma.PaymentInclude;
type PaymentRow = Prisma.PaymentGetPayload<{ include: typeof paymentInclude }>;
type PatientRow = Prisma.PatientGetPayload<{ select: typeof patientSelect }>;

const patientDto = (p: PatientRow) => ({
  id: p.id,
  fullName: fullName(p),
  phone: p.phone,
  birthDate: p.birthDate?.toISOString().slice(0, 10) ?? null,
});

const toPaymentDto = (p: PaymentRow, refundedAmount = 0): PaymentDto => ({
  id: p.id,
  visitId: p.visitId,
  patient: patientDto(p.patient),
  type: p.type,
  method: p.method,
  amount: p.amount,
  note: p.note,
  reason: p.reason,
  refundOfId: p.refundOfId,
  refundedAmount: p.type === PaymentType.PAYMENT ? refundedAmount : 0,
  cashier: p.cashier,
  createdAt: p.createdAt.toISOString(),
});

/** Sof to'langan: Σ PAYMENT − Σ REFUND (arxitektura.md 7.3) */
export const netPaid = (
  rows: { type: PaymentType; _sum: { amount: number | null } }[],
) =>
  rows.reduce(
    (s, r) =>
      s + (r.type === PaymentType.PAYMENT ? 1 : -1) * (r._sum.amount ?? 0),
    0,
  );

const err = (
  code: (typeof ErrorCode)[keyof typeof ErrorCode],
  status: HttpStatus,
  message: string,
  details?: unknown,
) =>
  new AppException(
    code,
    status,
    message,
    details as Record<string, unknown> | undefined,
  );

/** api.md 4.11, TZ T-47 — to'lovlar, qaytarish, chegirma, balans, chek */
@Injectable()
export class PaymentsService {
  private readonly maxDiscountPercent: number;
  private readonly clinicName: string;
  private readonly clinicPhone: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.maxDiscountPercent =
      config.get<number>('CASHIER_MAX_DISCOUNT_PERCENT') ?? 10;
    this.clinicName = config.get<string>('CLINIC_NAME') ?? '';
    this.clinicPhone = config.get<string>('CLINIC_PHONE') ?? '';
  }

  // ───────────── Balans (qarz saqlanmaydi, har safar hisoblanadi) ─────────────

  /** Tashriflar bo'yicha sof to'langan summa — bitta groupBy so'rovi */
  async paidByVisit(
    visitIds: number[],
    client: Tx | PrismaService = this.prisma,
  ): Promise<Map<number, number>> {
    const map = new Map<number, number>();
    if (!visitIds.length) return map;
    const rows = await client.payment.groupBy({
      by: ['visitId', 'type'],
      where: { visitId: { in: visitIds } },
      _sum: { amount: true },
    });
    for (const r of rows) {
      map.set(
        r.visitId,
        (map.get(r.visitId) ?? 0) +
          (r.type === PaymentType.PAYMENT ? 1 : -1) * (r._sum.amount ?? 0),
      );
    }
    return map;
  }

  async getVisitBalance(visitId: number): Promise<VisitBalanceDto> {
    const v = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: { doctor: { select: doctorSelect } },
    });
    if (!v || v.status !== VisitStatus.COMPLETED)
      throw err(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Yakunlangan tashrif topilmadi',
      );
    const paid = (await this.paidByVisit([v.id])).get(v.id) ?? 0;
    return {
      visitId: v.id,
      completedAt: v.completedAt!.toISOString(),
      doctor: v.doctor,
      total: v.total,
      paid,
      debt: v.total - paid,
    };
  }

  /** Bemor balansi: faqat COMPLETED tashriflar, yangisi birinchi */
  async getPatientBalance(patientId: number): Promise<PatientBalanceDto> {
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: { id: true },
    });
    if (!patient)
      throw err(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Bemor topilmadi');
    const visits = await this.prisma.visit.findMany({
      where: { patientId, status: VisitStatus.COMPLETED },
      include: { doctor: { select: doctorSelect } },
      orderBy: { completedAt: 'desc' },
    });
    const paid = await this.paidByVisit(visits.map((v) => v.id));
    const rows = visits.map((v) => {
      const p = paid.get(v.id) ?? 0;
      return {
        visitId: v.id,
        completedAt: v.completedAt!.toISOString(),
        doctor: v.doctor,
        total: v.total,
        paid: p,
        debt: v.total - p,
      };
    });
    const totalBilled = rows.reduce((s, r) => s + r.total, 0);
    const totalPaid = rows.reduce((s, r) => s + r.paid, 0);
    return {
      patientId,
      totalBilled,
      totalPaid,
      debt: totalBilled - totalPaid,
      visits: rows,
    };
  }

  /** To'lanmagan (qarzi bor) yakunlangan tashriflar, eskisi birinchi. Qarz SQL ichida hisoblanadi */
  async unpaidVisits(q: UnpaidQueryDto): Promise<Paginated<UnpaidVisitDto>> {
    const term = q.search?.trim() ?? '';
    const digits = term.replace(/\D/g, '');
    let filter = Prisma.empty;
    if (digits.length >= 3) {
      filter = Prisma.sql`AND pt.phone LIKE ${'%' + digits + '%'}`;
    } else if (term) {
      const words = term.split(/\s+/).filter(Boolean).slice(0, 4);
      filter = Prisma.sql`AND ${Prisma.join(
        words.map((w) => {
          const like = `%${w}%`;
          return Prisma.sql`(pt."lastName" ILIKE ${like} OR pt."firstName" ILIKE ${like} OR pt."middleName" ILIKE ${like})`;
        }),
        ' AND ',
      )}`;
    }
    const rows = await this.prisma.$queryRaw<
      { id: number; paid: number; cnt: number }[]
    >`
      WITH b AS (
        SELECT v.id, v."completedAt", v.total,
               COALESCE(SUM(CASE WHEN p.type = 'PAYMENT' THEN p.amount WHEN p.type = 'REFUND' THEN -p.amount END), 0)::int AS paid
        FROM "Visit" v
        JOIN "Patient" pt ON pt.id = v."patientId"
        LEFT JOIN "Payment" p ON p."visitId" = v.id
        WHERE v.status = 'COMPLETED' ${filter}
        GROUP BY v.id
      )
      SELECT id, paid, (COUNT(*) OVER())::int AS cnt
      FROM b WHERE total - paid > 0
      ORDER BY "completedAt" ASC, id ASC
      LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`;
    const visits = await this.prisma.visit.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      include: {
        doctor: { select: doctorSelect },
        patient: { select: patientSelect },
      },
    });
    const byId = new Map(visits.map((v) => [v.id, v]));
    const items = rows.map((r) => {
      const v = byId.get(r.id)!;
      return {
        visitId: v.id,
        completedAt: v.completedAt!.toISOString(),
        doctor: v.doctor,
        patient: patientDto(v.patient),
        total: v.total,
        paid: r.paid,
        debt: v.total - r.paid,
      };
    });
    return {
      items,
      total: rows[0]?.cnt ?? 0,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  /** Kassir uchun tashrif hisobi (tibbiy ma'lumotsiz) */
  async bill(visitId: number): Promise<VisitBillDto> {
    const v = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        patient: { select: patientSelect },
        doctor: { select: doctorSelect },
        services: { orderBy: { id: 'asc' } },
      },
    });
    if (!v)
      throw err(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Tashrif topilmadi');
    const payments = await this.prisma.payment.findMany({
      where: { visitId },
      include: paymentInclude,
      orderBy: { id: 'asc' },
    });
    const refunded = new Map<number, number>();
    for (const p of payments)
      if (p.refundOfId)
        refunded.set(
          p.refundOfId,
          (refunded.get(p.refundOfId) ?? 0) + p.amount,
        );
    const paid = payments.reduce(
      (s, p) => s + (p.type === PaymentType.PAYMENT ? p.amount : -p.amount),
      0,
    );
    return {
      visitId: v.id,
      status: v.status,
      completedAt: v.completedAt?.toISOString() ?? null,
      patient: patientDto(v.patient),
      doctor: v.doctor,
      lines: v.services.map((s) => ({
        id: s.id,
        serviceName: s.serviceName,
        toothNumber: s.toothNumber,
        quantity: s.quantity,
        unitPrice: s.unitPrice,
        amount: s.amount,
      })),
      subtotal: v.subtotal,
      discountAmount: v.discountAmount,
      discountReason: v.discountReason,
      total: v.total,
      paid,
      debt: v.status === VisitStatus.COMPLETED ? v.total - paid : 0,
      canDiscount:
        v.status === VisitStatus.COMPLETED &&
        !payments.some((p) => p.type === PaymentType.PAYMENT),
      cashierMaxDiscount: Math.floor(
        (v.subtotal * this.maxDiscountPercent) / 100,
      ),
      payments: payments.map((p) => toPaymentDto(p, refunded.get(p.id) ?? 0)),
    };
  }

  /** Tashrif qatorini qulflaydi (ikki kassir bir vaqtda) */
  private async lockVisit(tx: Tx, visitId: number) {
    const rows = await tx.$queryRaw<
      {
        id: number;
        status: string;
        total: number;
        subtotal: number;
        patientId: number;
      }[]
    >`
      SELECT id, status::text AS status, total, subtotal, "patientId" FROM "Visit" WHERE id = ${visitId} FOR UPDATE`;
    if (!rows[0])
      throw err(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Tashrif topilmadi');
    return rows[0];
  }

  private async netPaidTx(tx: Tx, visitId: number) {
    const rows = await tx.payment.groupBy({
      by: ['type'],
      where: { visitId },
      _sum: { amount: true },
    });
    return netPaid(rows);
  }

  // ───────────── To'lov ─────────────

  /** Idempotent: xuddi shu kalit qayta kelsa — yangi to'lov yo'q, avvalgisi (created=false) */
  async pay(
    dto: CreatePaymentDto,
    key: string | undefined,
    user: CurrentUserPayload,
    ip?: string,
  ) {
    const clientRequestId = key?.trim();
    if (!clientRequestId || clientRequestId.length > 100) {
      throw err(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Idempotency-Key sarlavhasi majburiy (UUID)',
      );
    }
    const existing = await this.findByKey(clientRequestId);
    if (existing) return this.repeat(existing, dto);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const visit = await this.lockVisit(tx, dto.visitId);
        if (visit.status !== VisitStatus.COMPLETED) {
          throw err(
            ErrorCode.INVALID_STATUS_TRANSITION,
            HttpStatus.UNPROCESSABLE_ENTITY,
            "To'lov faqat yakunlangan tashrifga qabul qilinadi",
          );
        }
        const debt = visit.total - (await this.netPaidTx(tx, dto.visitId));
        if (dto.amount > debt) {
          throw err(
            ErrorCode.PAYMENT_EXCEEDS_DEBT,
            HttpStatus.UNPROCESSABLE_ENTITY,
            `Summa qarzdan katta (qarz: ${debt} so'm)`,
            { debt },
          );
        }
        const payment = await tx.payment.create({
          data: {
            visitId: dto.visitId,
            patientId: visit.patientId,
            type: PaymentType.PAYMENT,
            method: dto.method,
            amount: dto.amount,
            note: dto.note?.trim() || null,
            cashierId: user.id,
            clientRequestId,
          },
          include: paymentInclude,
        });
        await this.audit.log(
          {
            actorId: user.id,
            action: 'PAYMENT',
            entity: 'Payment',
            entityId: payment.id,
            summary: `Tashrif ${dto.visitId}: ${dto.amount} so'm (${dto.method})`,
            after: {
              visitId: dto.visitId,
              amount: dto.amount,
              method: dto.method,
              debtBefore: debt,
            },
            ip,
          },
          tx,
        );
        return payment;
      });
      return { payment: toPaymentDto(created), created: true };
    } catch (e) {
      // Bir vaqtda kelgan ikki so'rov: ikkinchisi unique kalitga uriladi — avvalgisini qaytaramiz
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const again = await this.findByKey(clientRequestId);
        if (again) return this.repeat(again, dto);
      }
      throw e;
    }
  }

  private findByKey(clientRequestId: string) {
    return this.prisma.payment.findUnique({
      where: { clientRequestId },
      include: paymentInclude,
    });
  }

  private repeat(existing: PaymentRow, dto: CreatePaymentDto) {
    if (existing.visitId !== dto.visitId || existing.amount !== dto.amount) {
      throw err(
        ErrorCode.CONFLICT,
        HttpStatus.CONFLICT,
        "Bu Idempotency-Key boshqa to'lov uchun ishlatilgan",
      );
    }
    return { payment: toPaymentDto(existing), created: false };
  }

  // ───────────── Qaytarish (faqat ADMIN) ─────────────

  async refund(
    paymentId: number,
    dto: RefundDto,
    user: CurrentUserPayload,
    ip?: string,
  ): Promise<PaymentDto> {
    const original = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });
    if (!original)
      throw err(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, "To'lov topilmadi");
    if (original.type !== PaymentType.PAYMENT) {
      throw err(
        ErrorCode.INVALID_STATUS_TRANSITION,
        HttpStatus.UNPROCESSABLE_ENTITY,
        "Faqat to'lovni qaytarish mumkin",
      );
    }
    const created = await this.prisma.$transaction(async (tx) => {
      await this.lockVisit(tx, original.visitId);
      const done = await tx.payment.aggregate({
        where: { refundOfId: paymentId },
        _sum: { amount: true },
      });
      const refundable = original.amount - (done._sum.amount ?? 0);
      if (dto.amount > refundable) {
        throw err(
          ErrorCode.PAYMENT_EXCEEDS_DEBT,
          HttpStatus.UNPROCESSABLE_ENTITY,
          `Qaytarish summasi qaytarilmagan qismdan katta (${refundable} so'm)`,
          { refundable },
        );
      }
      const refund = await tx.payment.create({
        data: {
          visitId: original.visitId,
          patientId: original.patientId,
          type: PaymentType.REFUND,
          method: original.method,
          amount: dto.amount,
          refundOfId: paymentId,
          reason: dto.reason.trim(),
          cashierId: user.id,
        },
        include: paymentInclude,
      });
      await this.audit.log(
        {
          actorId: user.id,
          action: 'REFUND',
          entity: 'Payment',
          entityId: refund.id,
          summary: `To'lov ${paymentId} dan ${dto.amount} so'm qaytarildi: ${dto.reason.trim()}`,
          after: {
            refundOfId: paymentId,
            amount: dto.amount,
            method: original.method,
          },
          ip,
        },
        tx,
      );
      return refund;
    });
    return toPaymentDto(created);
  }

  // ───────────── Chegirma ─────────────

  async discount(
    visitId: number,
    dto: DiscountDto,
    user: CurrentUserPayload,
    ip?: string,
  ): Promise<VisitBillDto> {
    await this.prisma.$transaction(async (tx) => {
      const v = await this.lockVisit(tx, visitId);
      if (v.status !== VisitStatus.COMPLETED) {
        throw err(
          ErrorCode.DISCOUNT_NOT_ALLOWED,
          HttpStatus.UNPROCESSABLE_ENTITY,
          'Chegirma faqat yakunlangan tashrifga',
        );
      }
      const paidCount = await tx.payment.count({
        where: { visitId, type: PaymentType.PAYMENT },
      });
      if (paidCount > 0) {
        throw err(
          ErrorCode.DISCOUNT_NOT_ALLOWED,
          HttpStatus.UNPROCESSABLE_ENTITY,
          "Tashrifga to'lov qilingan — chegirma berib bo'lmaydi",
        );
      }
      if (dto.amount > v.subtotal) {
        throw err(
          ErrorCode.DISCOUNT_NOT_ALLOWED,
          HttpStatus.UNPROCESSABLE_ENTITY,
          'Chegirma xizmatlar summasidan katta',
        );
      }
      const max = Math.floor((v.subtotal * this.maxDiscountPercent) / 100);
      if (!user.roles.includes(Role.ADMIN) && dto.amount > max) {
        throw err(
          ErrorCode.DISCOUNT_NOT_ALLOWED,
          HttpStatus.UNPROCESSABLE_ENTITY,
          `Kassir ${this.maxDiscountPercent}% gacha chegirma beradi (${max} so'm)`,
          { max },
        );
      }
      const before = await tx.visit.findUniqueOrThrow({
        where: { id: visitId },
        select: { discountAmount: true, discountReason: true, total: true },
      });
      const reason = dto.reason.trim();
      await tx.visit.update({
        where: { id: visitId },
        data: {
          discountAmount: dto.amount,
          discountReason: dto.amount ? reason : null,
          total: v.subtotal - dto.amount,
        },
      });
      await this.audit.log(
        {
          actorId: user.id,
          action: 'DISCOUNT',
          entity: 'Visit',
          entityId: visitId,
          summary: `${dto.amount} so'm: ${reason}`,
          before,
          after: {
            discountAmount: dto.amount,
            discountReason: reason,
            total: v.subtotal - dto.amount,
          },
          ip,
        },
        tx,
      );
    });
    return this.bill(visitId);
  }

  // ───────────── Kassa jurnali va chek ─────────────

  async list(q: PaymentListQueryDto): Promise<PaymentListDto> {
    const where: Prisma.PaymentWhereInput = {
      ...((q.from || q.to) && {
        createdAt: {
          ...(q.from && { gte: new Date(q.from) }),
          ...(q.to && { lt: new Date(q.to) }),
        },
      }),
      ...(q.method && { method: q.method }),
      ...(q.cashierId && { cashierId: q.cashierId }),
    };
    const [rows, total, sums] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: paymentInclude,
        orderBy: { id: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      this.prisma.payment.count({ where }),
      this.prisma.payment.groupBy({
        by: ['type', 'method'],
        where,
        _sum: { amount: true },
      }),
    ]);
    const refundedRows = await this.prisma.payment.groupBy({
      by: ['refundOfId'],
      where: {
        refundOfId: {
          in: rows
            .filter((r) => r.type === PaymentType.PAYMENT)
            .map((r) => r.id),
        },
      },
      _sum: { amount: true },
    });
    const refunded = new Map(
      refundedRows.map((r) => [r.refundOfId!, r._sum.amount ?? 0]),
    );
    const sumOf = (type: PaymentType, method?: string) =>
      sums
        .filter((s) => s.type === type && (!method || s.method === method))
        .reduce((a, s) => a + (s._sum.amount ?? 0), 0);
    const totals = {
      cash: sumOf(PaymentType.PAYMENT, 'CASH'),
      card: sumOf(PaymentType.PAYMENT, 'CARD'),
      transfer: sumOf(PaymentType.PAYMENT, 'TRANSFER'),
      refunds: sumOf(PaymentType.REFUND),
      net: sumOf(PaymentType.PAYMENT) - sumOf(PaymentType.REFUND),
    };
    return {
      items: rows.map((r) => toPaymentDto(r, refunded.get(r.id) ?? 0)),
      total,
      page: q.page,
      pageSize: q.pageSize,
      totals,
    };
  }

  async receipt(paymentId: number): Promise<ReceiptDto> {
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        cashier: { select: { fullName: true } },
        visit: {
          include: {
            patient: { select: patientSelect },
            doctor: { select: { fullName: true } },
            services: { orderBy: { id: 'asc' } },
          },
        },
      },
    });
    if (!p)
      throw err(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, "To'lov topilmadi");
    const upTo = await this.prisma.payment.groupBy({
      by: ['type'],
      where: { visitId: p.visitId, id: { lte: p.id } },
      _sum: { amount: true },
    });
    const paidTotal = netPaid(upTo);
    const v = p.visit;
    return {
      receiptNo: String(p.id).padStart(6, '0'),
      clinicName: this.clinicName,
      clinicPhone: this.clinicPhone,
      createdAt: p.createdAt.toISOString(),
      cashier: p.cashier.fullName,
      patient: fullName(v.patient),
      doctor: v.doctor.fullName,
      lines: v.services.map((s) => ({
        name: s.serviceName,
        toothNumber: s.toothNumber,
        quantity: s.quantity,
        unitPrice: s.unitPrice,
        amount: s.amount,
      })),
      subtotal: v.subtotal,
      discountAmount: v.discountAmount,
      total: v.total,
      paidNow: p.type === PaymentType.PAYMENT ? p.amount : -p.amount,
      method: p.method,
      paidTotal,
      debtLeft: v.total - paidTotal,
      type: p.type,
    };
  }
}
