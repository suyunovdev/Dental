import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { AuditService } from '../audit/audit.service.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { ErrorCode } from '../common/errors.js';
import { Prisma, Role } from '../generated/prisma/client.js';
import { PaymentsService, netPaid } from './payments.service.js';

const user = (roles: Role[]): CurrentUserPayload => ({
  id: 3,
  fullName: 'K',
  username: 'k',
  roles,
  isActive: true,
  mustChangePassword: false,
});
const sums = (pay: number[], ref: number[] = []) => [
  ...(pay.length
    ? [
        {
          type: 'PAYMENT' as const,
          _sum: { amount: pay.reduce((a, b) => a + b, 0) },
        },
      ]
    : []),
  ...(ref.length
    ? [
        {
          type: 'REFUND' as const,
          _sum: { amount: ref.reduce((a, b) => a + b, 0) },
        },
      ]
    : []),
];
const row = {
  id: 1,
  visitId: 10,
  patientId: 5,
  type: 'PAYMENT',
  method: 'CASH',
  amount: 200000,
  note: null,
  reason: null,
  refundOfId: null,
  clientRequestId: 'k1',
  createdAt: new Date(),
  cashierId: 3,
  cashier: { id: 3, fullName: 'K' },
  patient: {
    id: 5,
    lastName: 'Valiyev',
    firstName: 'Ali',
    middleName: null,
    phone: '+998901112233',
    birthDate: null,
  },
};

describe('PaymentsService — qarz jadvali (TZ T-47)', () => {
  // Jami, to'lovlar, qaytarish → kutilgan qarz
  const cases: [string, number, number[], number[], number][] = [
    ["To'liq to'lov", 500000, [500000], [], 0],
    ['Qisman', 500000, [200000], [], 300000],
    ['Ikki qismda', 500000, [200000, 300000], [], 0],
    ['50 000 chegirma', 450000, [200000], [], 250000],
    ["Xato to'lov qaytarildi", 500000, [500000], [100000], 100000],
  ];
  it.each(cases)('%s', (_n, total, pay, ref, debt) => {
    expect(total - netPaid(sums(pay, ref))).toBe(debt);
  });
});

describe('PaymentsService (T-47)', () => {
  const tx = {
    $queryRaw: vi.fn(),
    payment: {
      groupBy: vi.fn(),
      create: vi.fn(),
      aggregate: vi.fn(),
      count: vi.fn(),
    },
    visit: { update: vi.fn(), findUniqueOrThrow: vi.fn() },
  };
  const prisma = {
    payment: { findUnique: vi.fn(), findMany: vi.fn(async () => []) },
    visit: { findUnique: vi.fn() },
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const audit = { log: vi.fn() };
  const config = {
    get: (k: string) =>
      ({
        CASHIER_MAX_DISCOUNT_PERCENT: 10,
        CLINIC_NAME: 'Klinika',
        CLINIC_PHONE: '+998',
      })[k],
  };
  let s: PaymentsService;
  const lock = (over: Record<string, unknown> = {}) =>
    tx.$queryRaw.mockResolvedValue([
      {
        id: 10,
        status: 'COMPLETED',
        total: 500000,
        subtotal: 500000,
        patientId: 5,
        ...over,
      },
    ]);

  beforeEach(() => {
    vi.clearAllMocks();
    prisma.payment.findUnique.mockResolvedValue(null);
    tx.payment.groupBy.mockResolvedValue([]);
    s = new PaymentsService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      config as unknown as ConfigService,
    );
  });

  it("Idempotency-Key yo'q → 400", async () => {
    await expect(
      s.pay(
        { visitId: 10, amount: 1000, method: 'CASH' },
        undefined,
        user([Role.CASHIER]),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });

  it("qarzdan katta summa → 422 PAYMENT_EXCEEDS_DEBT, to'lov yozilmaydi", async () => {
    lock();
    tx.payment.groupBy.mockResolvedValue(sums([200000]));
    await expect(
      s.pay(
        { visitId: 10, amount: 300001, method: 'CASH' },
        'k1',
        user([Role.CASHIER]),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.PAYMENT_EXCEEDS_DEBT });
    expect(tx.payment.create).not.toHaveBeenCalled();
  });

  it("yakunlanmagan tashrifga to'lov → 422", async () => {
    lock({ status: 'OPEN' });
    await expect(
      s.pay(
        { visitId: 10, amount: 1000, method: 'CASH' },
        'k1',
        user([Role.CASHIER]),
      ),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("to'lov: qator qulflanadi, kalit yoziladi, audit", async () => {
    lock();
    tx.payment.create.mockResolvedValue(row);
    const r = await s.pay(
      { visitId: 10, amount: 200000, method: 'CASH' },
      'k1',
      user([Role.CASHIER]),
    );
    expect(r.created).toBe(true);
    expect(String(tx.$queryRaw.mock.calls[0][0].join('?'))).toContain(
      'FOR UPDATE',
    );
    expect(tx.payment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          clientRequestId: 'k1',
          type: 'PAYMENT',
          cashierId: 3,
        }),
      }),
    );
    expect(audit.log).toHaveBeenCalled();
  });

  it("takror kalit → yangi to'lov yo'q, avvalgisi (created=false)", async () => {
    prisma.payment.findUnique.mockResolvedValue(row);
    const r = await s.pay(
      { visitId: 10, amount: 200000, method: 'CASH' },
      'k1',
      user([Role.CASHIER]),
    );
    expect(r).toMatchObject({ created: false, payment: { id: 1 } });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("bir vaqtdagi ikki so'rov: unique (P2002) → avvalgisi qaytadi", async () => {
    lock();
    prisma.payment.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(row);
    tx.payment.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('unique', {
        code: 'P2002',
        clientVersion: 'x',
      }),
    );
    const r = await s.pay(
      { visitId: 10, amount: 200000, method: 'CASH' },
      'k1',
      user([Role.CASHIER]),
    );
    expect(r.created).toBe(false);
  });

  it("qaytarish: qaytarilmagan qismdan katta → 422; usul asl to'lovniki", async () => {
    prisma.payment.findUnique.mockResolvedValue({ ...row, method: 'CARD' });
    lock();
    tx.payment.aggregate.mockResolvedValue({ _sum: { amount: 150000 } });
    await expect(
      s.refund(1, { amount: 50001, reason: 'Xato' }, user([Role.ADMIN])),
    ).rejects.toMatchObject({ code: ErrorCode.PAYMENT_EXCEEDS_DEBT });
    tx.payment.create.mockResolvedValue({
      ...row,
      id: 2,
      type: 'REFUND',
      amount: 50000,
      method: 'CARD',
      refundOfId: 1,
    });
    await s.refund(1, { amount: 50000, reason: 'Xato' }, user([Role.ADMIN]));
    expect(tx.payment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'REFUND',
          method: 'CARD',
          refundOfId: 1,
        }),
      }),
    );
  });

  it("qaytarishni qaytarib bo'lmaydi", async () => {
    prisma.payment.findUnique.mockResolvedValue({ ...row, type: 'REFUND' });
    await expect(
      s.refund(1, { amount: 1, reason: 'Xato' }, user([Role.ADMIN])),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('chegirma: kassir 10% dan oshsa → 422, ADMIN cheksiz', async () => {
    lock();
    tx.payment.count.mockResolvedValue(0);
    tx.visit.findUniqueOrThrow.mockResolvedValue({
      discountAmount: 0,
      discountReason: null,
      total: 500000,
    });
    prisma.visit.findUnique.mockResolvedValue(null);
    await expect(
      s.discount(
        10,
        { amount: 50001, reason: 'Doimiy mijoz' },
        user([Role.CASHIER]),
      ),
    ).rejects.toMatchObject({ code: ErrorCode.DISCOUNT_NOT_ALLOWED });
    await s
      .discount(
        10,
        { amount: 200000, reason: 'Rahbar ruxsati' },
        user([Role.ADMIN]),
      )
      .catch(() => undefined);
    expect(tx.visit.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: {
        discountAmount: 200000,
        discountReason: 'Rahbar ruxsati',
        total: 300000,
      },
    });
  });

  it("chegirma: to'lov qilingan bo'lsa → 422", async () => {
    lock();
    tx.payment.count.mockResolvedValue(1);
    await expect(
      s.discount(10, { amount: 1000, reason: 'Sabab' }, user([Role.ADMIN])),
    ).rejects.toMatchObject({ code: ErrorCode.DISCOUNT_NOT_ALLOWED });
  });
});
