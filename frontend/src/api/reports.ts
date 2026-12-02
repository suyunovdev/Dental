import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from './client';
import type { components } from './schema';
import type { Paginated } from './payments';

/** Hisobotlar (api.md 4.12, T-48/T-49). Sanalar — Toshkent kuni, YYYY-MM-DD */
export type Summary = components['schemas']['SummaryDto'];
export type DailyRevenueRow = components['schemas']['DailyRevenueRowDto'];
export type DoctorReportRow = components['schemas']['DoctorReportRowDto'];
export type DebtorRow = components['schemas']['DebtorRowDto'];

export const reportKeys = {
  summary: (date: string) => ['reports', 'summary', date] as const,
  daily: (from: string, to: string) => ['reports', 'daily', from, to] as const,
  doctors: (from: string, to: string) => ['reports', 'doctors', from, to] as const,
  debtors: (p: { page: number; pageSize: number; minDebt?: number }) =>
    ['reports', 'debtors', p] as const,
};

export function useSummary(date: string) {
  return useQuery({
    queryKey: reportKeys.summary(date),
    queryFn: async () => (await api.get<Summary>('/reports/summary', { params: { date } })).data,
    refetchInterval: 60_000,
  });
}

export function useDailyRevenue(from: string, to: string) {
  return useQuery({
    queryKey: reportKeys.daily(from, to),
    queryFn: async () =>
      (await api.get<DailyRevenueRow[]>('/reports/daily-revenue', { params: { from, to } })).data,
    placeholderData: keepPreviousData,
  });
}

export function useDoctorsReport(from: string, to: string) {
  return useQuery({
    queryKey: reportKeys.doctors(from, to),
    queryFn: async () =>
      (await api.get<DoctorReportRow[]>('/reports/doctors', { params: { from, to } })).data,
    placeholderData: keepPreviousData,
  });
}

export function useDebtors(params: { page: number; pageSize: number; minDebt?: number }) {
  return useQuery({
    queryKey: reportKeys.debtors(params),
    queryFn: async () => (await api.get<Paginated<DebtorRow>>('/reports/debtors', { params })).data,
    placeholderData: keepPreviousData,
  });
}
