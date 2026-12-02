import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from './client';
import type { Paginated } from './patients';

/** Amallar jurnali yozuvi (docs/api.md 3-bo'lim va 4.13, T-58) */
export interface AuditLogEntry {
  id: number;
  actor: { id: number; fullName: string } | null;
  action: string;
  entity: string;
  entityId: number | null;
  summary: string | null;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: string;
}

export interface AuditLogListParams {
  entity?: string;
  entityId?: number;
  page?: number;
  pageSize?: number;
}

export const getAuditLogs = async (params: AuditLogListParams) =>
  (await api.get<Paginated<AuditLogEntry>>('/audit-logs', { params })).data;

export const usePatientAuditLogs = (patientId: number, page = 1, pageSize = 20) =>
  useQuery({
    queryKey: ['audit-logs', 'Patient', patientId, page, pageSize],
    queryFn: () => getAuditLogs({ entity: 'Patient', entityId: patientId, page, pageSize }),
    enabled: patientId > 0,
    placeholderData: keepPreviousData,
  });
