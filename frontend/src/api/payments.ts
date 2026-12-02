import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { api, getErrorMessage } from './client';
import type { components } from './schema';

/** To'lovlar (api.md 4.11, T-47) */
export type Payment = components['schemas']['PaymentDto'];
export type PaymentMethod = Payment['method'];
export type UnpaidVisit = components['schemas']['UnpaidVisitDto'];
export type PatientBalance = components['schemas']['PatientBalanceDto'];
export type VisitBill = components['schemas']['VisitBillDto'];
export type Receipt = components['schemas']['ReceiptDto'];
export type PaymentList = components['schemas']['PaymentListDto'];

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const paymentKeys = {
  all: ['payments'] as const,
  unpaid: (p: { search?: string; page: number; pageSize: number }) =>
    ['payments', 'unpaid', p] as const,
  list: (p: Record<string, unknown>) => ['payments', 'list', p] as const,
  bill: (visitId: number) => ['payments', 'bill', visitId] as const,
  balance: (patientId: number) => ['payments', 'balance', patientId] as const,
};

export function useUnpaidVisits(params: { search?: string; page: number; pageSize: number }) {
  return useQuery({
    queryKey: paymentKeys.unpaid(params),
    queryFn: async () =>
      (await api.get<Paginated<UnpaidVisit>>('/payments/unpaid-visits', { params })).data,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
}

export function usePayments(params: {
  from?: string;
  to?: string;
  method?: PaymentMethod;
  page: number;
  pageSize: number;
}) {
  return useQuery({
    queryKey: paymentKeys.list(params),
    queryFn: async () => (await api.get<PaymentList>('/payments', { params })).data,
    placeholderData: keepPreviousData,
  });
}

export function useVisitBill(visitId: number | null) {
  return useQuery({
    queryKey: paymentKeys.bill(visitId ?? 0),
    queryFn: async () => (await api.get<VisitBill>(`/visits/${visitId}/bill`)).data,
    enabled: !!visitId,
  });
}

export function usePatientBalance(patientId: number, enabled = true) {
  return useQuery({
    queryKey: paymentKeys.balance(patientId),
    queryFn: async () => (await api.get<PatientBalance>(`/patients/${patientId}/balance`)).data,
    enabled: enabled && patientId > 0,
  });
}

export async function fetchReceipt(paymentId: number): Promise<Receipt> {
  return (await api.get<Receipt>(`/payments/${paymentId}/receipt`)).data;
}

const invalidateAll = (qc: ReturnType<typeof useQueryClient>) =>
  qc.invalidateQueries({ queryKey: paymentKeys.all });

/**
 * To'lov. `idempotencyKey` oyna ochilganda bir marta yaratiladi va qayta urinishda xuddi shu kalit
 * yuboriladi — ikki marta bosish yoki tarmoq uzilishi ikkinchi to'lov yaratmaydi (arxitektura 7.3).
 */
export function useCreatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      idempotencyKey,
      ...dto
    }: {
      idempotencyKey: string;
      visitId: number;
      amount: number;
      method: PaymentMethod;
      note?: string;
    }) =>
      (
        await api.post<Payment>('/payments', dto, {
          headers: { 'Idempotency-Key': idempotencyKey },
        })
      ).data,
    onSuccess: () => invalidateAll(qc),
  });
}

export function useRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, amount, reason }: { id: number; amount: number; reason: string }) =>
      (await api.post<Payment>(`/payments/${id}/refund`, { amount, reason })).data,
    onSuccess: () => invalidateAll(qc),
  });
}

export function useDiscount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      visitId,
      amount,
      reason,
    }: {
      visitId: number;
      amount: number;
      reason: string;
    }) => (await api.post<VisitBill>(`/visits/${visitId}/discount`, { amount, reason })).data,
    onSuccess: (bill) => {
      qc.setQueryData(paymentKeys.bill(bill.visitId), bill);
      void invalidateAll(qc);
    },
  });
}

/** Pul xatolari: chegara yoki qarz summasi details'dan qo'shiladi */
export function paymentErrorMessage(error: unknown): string {
  return (
    getErrorMessage(error) +
    (axios.isAxiosError(error) && !error.response ? " — tarmoq xatosi, qayta urinib ko'ring" : '')
  );
}
