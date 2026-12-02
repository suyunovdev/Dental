import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import dayjs from '@/lib/dayjs';
import { api, getErrorMessage } from './client';
import type { components } from './schema';
import type { ScheduleDay } from './schedule';
import { scheduleKeys } from './schedule';

/** Qabullar (api.md 4.6, T-28/T-29). Tiplar backend Swagger'idan. */
export type Appointment = components['schemas']['AppointmentDto'];
export type AppointmentStatus = Appointment['status'];
export type CreateAppointmentDto = components['schemas']['CreateAppointmentDto'];
export type UpdateAppointmentDto = components['schemas']['UpdateAppointmentDto'];

export interface AppointmentRange {
  /** ISO vaqt; oraliq <= 31 kun (backend tekshiradi) */
  from: string;
  to: string;
  doctorId?: number;
  chairId?: number;
}

export const appointmentKeys = {
  all: ['appointments'] as const,
  range: (r: AppointmentRange) => ['appointments', r] as const,
};

export function useAppointments(range: AppointmentRange | null, refetchInterval = 60_000) {
  return useQuery({
    queryKey: appointmentKeys.range(range ?? { from: '', to: '' }),
    queryFn: async () => (await api.get<Appointment[]>('/appointments', { params: range })).data,
    enabled: range !== null,
    refetchInterval,
  });
}

/** Bemorning barcha qabullari (T-42, "Qabullar" tab) */
export function usePatientAppointments(patientId: number, enabled = true) {
  return useQuery({
    queryKey: [...appointmentKeys.all, 'patient', patientId] as const,
    queryFn: async () => (await api.get<Appointment[]>(`/patients/${patientId}/appointments`)).data,
    enabled: enabled && patientId > 0,
  });
}

export function useCreateAppointment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dto: CreateAppointmentDto) =>
      (await api.post<Appointment>('/appointments', dto)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appointmentKeys.all }),
  });
}

/**
 * Ko'chirish va cho'zish (sudrab). Optimistik: kesh darhol yangilanadi,
 * 409/422 kelsa avvalgi holatga qaytadi (T-31, 7-band).
 */
export function useMoveAppointment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, dto }: { id: number; dto: UpdateAppointmentDto }) =>
      (await api.patch<Appointment>(`/appointments/${id}`, dto)).data,
    onMutate: async ({ id, dto }) => {
      await queryClient.cancelQueries({ queryKey: appointmentKeys.all });
      const snapshot = queryClient.getQueriesData<Appointment[]>({ queryKey: appointmentKeys.all });
      queryClient.setQueriesData<Appointment[]>({ queryKey: appointmentKeys.all }, (list) =>
        list?.map((a) =>
          a.id === id
            ? {
                ...a,
                startAt: dto.startAt ?? a.startAt,
                endAt: dto.endAt ?? a.endAt,
                doctor:
                  dto.doctorId && dto.doctorId !== a.doctor.id
                    ? { ...a.doctor, id: dto.doctorId }
                    : a.doctor,
              }
            : a,
        ),
      );
      return { snapshot };
    },
    onError: (_e, _v, context) => {
      context?.snapshot.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: appointmentKeys.all }),
  });
}

/** Status o'zgarishi — optimistik: kartochka darhol ko'chadi, xato bo'lsa joyiga qaytadi (T-33) */
export function useChangeAppointmentStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      status,
      reason,
    }: {
      id: number;
      status: AppointmentStatus;
      reason?: string;
    }) => (await api.post<Appointment>(`/appointments/${id}/status`, { status, reason })).data,
    onMutate: async ({ id, status, reason }) => {
      await queryClient.cancelQueries({ queryKey: appointmentKeys.all });
      const snapshot = queryClient.getQueriesData<Appointment[]>({ queryKey: appointmentKeys.all });
      queryClient.setQueriesData<Appointment[]>({ queryKey: appointmentKeys.all }, (list) =>
        list?.map((a) =>
          a.id === id
            ? {
                ...a,
                status,
                arrivedAt:
                  status === 'ARRIVED'
                    ? new Date().toISOString()
                    : status === 'SCHEDULED'
                      ? null
                      : a.arrivedAt,
                cancelReason: status === 'CANCELLED' ? (reason ?? null) : a.cancelReason,
              }
            : a,
        ),
      );
      return { snapshot };
    },
    onError: (_e, _v, context) => {
      context?.snapshot.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: appointmentKeys.all }),
  });
}

/** Ko'rinib turgan shifokorlarning ish jadvallari (kataklarni xiralashtirish uchun) */
export function useSchedules(doctorIds: number[]) {
  const results = useQueries({
    queries: doctorIds.map((id) => ({
      queryKey: scheduleKeys.schedule(id),
      queryFn: async () => (await api.get<ScheduleDay[]>(`/doctors/${id}/schedule`)).data,
      staleTime: 5 * 60_000,
    })),
  });
  const map = new Map<number, ScheduleDay[]>();
  doctorIds.forEach((id, i) => {
    const data = results[i]?.data;
    if (data) map.set(id, data);
  });
  return map;
}

/**
 * Qabul xatosi matni: 409 da band vaqt qo'shiladi ("Shifokor bu vaqtda band: 09:00–09:45"),
 * 422 OUTSIDE_WORKING_HOURS da ish jadvali haqida izoh (docs/dizayn/ekranlar.md, 7-bo'lim).
 */
export function appointmentErrorMessage(error: unknown): string {
  const base = getErrorMessage(error);
  if (!axios.isAxiosError(error)) return base;
  const data = error.response?.data as
    { code?: string; details?: { conflictWith?: { startAt: string; endAt: string } } } | undefined;
  const c = data?.details?.conflictWith;
  if (c) {
    const t = (iso: string) => dayjs(iso).tz('Asia/Tashkent').format('HH:mm');
    return `${base}: ${t(c.startAt)}–${t(c.endAt)}`;
  }
  if (data?.code === 'OUTSIDE_WORKING_HOURS') {
    return `Tanlangan vaqt shifokorning ish jadvalidan tashqarida. ${base}`;
  }
  return base;
}
