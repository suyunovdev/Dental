import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { components } from './schema';

/** Ish jadvali va kreslolar (api.md 4.3, T-30) */
export type ScheduleDay = components['schemas']['ScheduleDayDto'];
export type Chair = components['schemas']['ChairDto'];
export type CreateChairDto = components['schemas']['CreateChairDto'];
export type UpdateChairDto = components['schemas']['UpdateChairDto'];

export const scheduleKeys = {
  schedule: (doctorId: number) => ['schedule', doctorId] as const,
  chairs: ['chairs'] as const,
};

export function useDoctorSchedule(doctorId: number | null) {
  return useQuery({
    queryKey: scheduleKeys.schedule(doctorId ?? 0),
    queryFn: async () => (await api.get<ScheduleDay[]>(`/doctors/${doctorId}/schedule`)).data,
    enabled: doctorId !== null,
  });
}

export function useSaveSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ doctorId, days }: { doctorId: number; days: ScheduleDay[] }) =>
      (await api.put<ScheduleDay[]>(`/doctors/${doctorId}/schedule`, days)).data,
    onSuccess: (data, { doctorId }) => {
      queryClient.setQueryData(scheduleKeys.schedule(doctorId), data);
    },
  });
}

export function useChairs() {
  return useQuery({
    queryKey: scheduleKeys.chairs,
    queryFn: async () => (await api.get<Chair[]>('/chairs')).data,
  });
}

function useChairMutation<TVars>(fn: (vars: TVars) => Promise<Chair>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: scheduleKeys.chairs }),
  });
}

export const useCreateChair = () =>
  useChairMutation(async (dto: CreateChairDto) => (await api.post<Chair>('/chairs', dto)).data);
export const useUpdateChair = () =>
  useChairMutation(
    async ({ id, dto }: { id: number; dto: UpdateChairDto }) =>
      (await api.patch<Chair>(`/chairs/${id}`, dto)).data,
  );

export const WEEKDAYS = [
  'Dushanba',
  'Seshanba',
  'Chorshanba',
  'Payshanba',
  'Juma',
  'Shanba',
  'Yakshanba',
] as const;
