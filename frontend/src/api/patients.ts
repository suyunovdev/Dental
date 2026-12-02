/**
 * Dental platformasi (F-2) — Bemorlar API moduli (backend T-18 ga ulangan)
 * Arxitektura va kontrakt:
 * - docs/api.md 4.4-bo'lim (Bemorlar — T-18)
 * - docs/arxitektura.md 7.6-bo'lim (Bemorlar biznes qoidalari)
 * - docs/tz/nurmuhammad-frontend-2.md (T-22 qabul mezonlari)
 */

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { api, getErrorMessage } from './client';
import type { Role } from '../lib/labels';

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface Patient {
  id: number;
  firstName: string;
  lastName: string;
  middleName: string | null;
  fullName: string;
  birthDate: string | null; // ISO string '1990-05-15'
  gender: 'MALE' | 'FEMALE' | null;
  phone: string; // '+998901234567'
  phone2: string | null;
  address: string | null;
  allergies: string | null; // Allergiya va muhim kasalliklar
  note: string | null;
  isArchived: boolean;
  telegramLinked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PatientShort {
  id: number;
  fullName: string;
  phone: string;
  birthDate: string | null;
}

export interface CreatePatientDto {
  firstName: string;
  lastName: string;
  middleName?: string | null;
  birthDate?: string | null;
  gender?: 'MALE' | 'FEMALE' | null;
  phone: string;
  phone2?: string | null;
  address?: string | null;
  allergies?: string | null;
  note?: string | null;
}

export interface UpdatePatientDto {
  firstName?: string;
  lastName?: string;
  middleName?: string | null;
  birthDate?: string | null;
  gender?: 'MALE' | 'FEMALE' | null;
  phone?: string;
  phone2?: string | null;
  address?: string | null;
  allergies?: string | null;
  note?: string | null;
}

export interface PatientListParams {
  search?: string;
  page?: number;
  pageSize?: number;
  archived?: boolean;
  includeArchived?: boolean; // Orqaga moslik uchun
}

export class ApiError extends Error {
  statusCode: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

/**
 * Backend xatosini (api.md 2-bo'lim) sahifalar ishlatadigan ApiError ga aylantiradi.
 * PATIENT_DUPLICATE da backend `details.existingId` beradi, forma `existingPatientId` kutadi.
 */
function toApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error) && error.response) {
    const data = (error.response.data ?? {}) as {
      code?: string;
      details?: Record<string, unknown>;
    };
    const details = data.details ? { ...data.details } : undefined;
    if (details && 'existingId' in details) details.existingPatientId = details.existingId;
    return new ApiError(
      error.response.status,
      data.code ?? 'ERROR',
      getErrorMessage(error),
      details,
    );
  }
  return new ApiError(0, 'NETWORK_ERROR', getErrorMessage(error));
}

async function call<T>(fn: () => Promise<{ data: T }>): Promise<T> {
  try {
    return (await fn()).data;
  } catch (e) {
    throw toApiError(e);
  }
}

/** Bo'sh satr va null — "maydonni tozalash"; backend ikkalasini null qiladi */
const clean = <T extends object>(dto: T): T =>
  Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) as T;

/** 4.4 GET /api/patients */
export function getPatients(params?: PatientListParams): Promise<Paginated<Patient>> {
  const archived = params?.archived ?? params?.includeArchived;
  return call(() =>
    api.get<Paginated<Patient>>('/patients', {
      params: {
        search: params?.search?.trim() || undefined,
        archived: archived || undefined,
        page: params?.page,
        pageSize: params?.pageSize,
      },
    }),
  );
}

/** 4.4 GET /api/patients/:id */
export function getPatient(id: number): Promise<Patient> {
  return call(() => api.get<Patient>(`/patients/${id}`));
}

/** 4.4 GET /api/patients/check-phone?phone= */
export function checkPhone(phone: string): Promise<PatientShort[]> {
  return call(() => api.get<PatientShort[]>('/patients/check-phone', { params: { phone } }));
}

/** 4.4 POST /api/patients */
export function createPatient(data: CreatePatientDto): Promise<Patient> {
  return call(() => api.post<Patient>('/patients', clean(data)));
}

/**
 * 4.4 PATCH /api/patients/:id
 * DOCTOR faqat allergiyani o'zgartiradi: boshqa maydon yuborilsa backend 403 qaytaradi,
 * shuning uchun shifokor nomidan faqat `allergies` jo'natiladi.
 */
export function updatePatient(
  id: number,
  data: UpdatePatientDto,
  callerRole?: Role,
): Promise<Patient> {
  const body = callerRole === 'DOCTOR' ? { allergies: data.allergies ?? null } : clean(data);
  return call(() => api.patch<Patient>(`/patients/${id}`, body));
}

/** 4.4 POST /api/patients/:id/archive (ADMIN) */
export function archivePatient(id: number): Promise<Patient> {
  return call(() => api.post<Patient>(`/patients/${id}/archive`));
}

/** 4.4 POST /api/patients/:id/unarchive (ADMIN) */
export function unarchivePatient(id: number): Promise<Patient> {
  return call(() => api.post<Patient>(`/patients/${id}/unarchive`));
}

// -------------------------------------------------------------
// TanStack Query Hook'lari (arxitektura.md 181-qator va TZ T-22)
// -------------------------------------------------------------

export const usePatients = (params: PatientListParams) =>
  useQuery({
    queryKey: ['patients', params],
    queryFn: () => getPatients(params),
    placeholderData: keepPreviousData,
  });

export const usePatient = (id: number) =>
  useQuery({
    queryKey: ['patients', id],
    queryFn: () => getPatient(id),
    enabled: id > 0,
  });

export const useCreatePatient = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreatePatientDto) => createPatient(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
  });
};

export const useUpdatePatient = (callerRole?: Role) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdatePatientDto }) =>
      updatePatient(id, data, callerRole),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      queryClient.invalidateQueries({ queryKey: ['patients', variables.id] });
    },
  });
};

export const useArchivePatient = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => archivePatient(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
  });
};

export const useUnarchivePatient = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => unarchivePatient(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
  });
};
