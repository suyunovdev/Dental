import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { components } from './schema';
import { appointmentKeys } from './appointments';

/** Tashriflar (api.md 4.7, T-38) va tish formulasi (4.8, T-37) */
export type Visit = components['schemas']['VisitDto'];
export type VisitServiceLine = components['schemas']['VisitServiceLineDto'];
export type ToothState = components['schemas']['ToothStateDto'];
export type ToothRecord = components['schemas']['ToothRecordDto'];
export type ToothStatus = ToothState['status'];

export const visitKeys = {
  one: (id: number) => ['visits', id] as const,
  patient: (patientId: number) => ['visits', 'patient', patientId] as const,
  teeth: (patientId: number) => ['teeth', patientId] as const,
  history: (patientId: number, tooth: number) => ['teeth', patientId, tooth] as const,
};

export function useVisit(id: number) {
  return useQuery({
    queryKey: visitKeys.one(id),
    queryFn: async () => (await api.get<Visit>(`/visits/${id}`)).data,
    enabled: id > 0,
  });
}

export function usePatientVisits(patientId: number, enabled = true) {
  return useQuery({
    queryKey: visitKeys.patient(patientId),
    queryFn: async () => (await api.get<Visit[]>(`/patients/${patientId}/visits`)).data,
    enabled: enabled && patientId > 0,
  });
}

/** Tashrif mutatsiyalari: javob — yangilangan Visit, kesh shu bilan almashtiriladi */
function useVisitMutation<TVars>(fn: (vars: TVars) => Promise<Visit>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (visit) => {
      queryClient.setQueryData(visitKeys.one(visit.id), visit);
      void queryClient.invalidateQueries({ queryKey: visitKeys.patient(visit.patient.id) });
      void queryClient.invalidateQueries({ queryKey: appointmentKeys.all });
    },
  });
}

export const useStartVisit = () =>
  useVisitMutation(
    async (appointmentId: number) => (await api.post<Visit>('/visits', { appointmentId })).data,
  );
export const useUpdateVisit = () =>
  useVisitMutation(
    async ({
      id,
      dto,
    }: {
      id: number;
      dto: { complaint?: string; diagnosis?: string; note?: string };
    }) => (await api.patch<Visit>(`/visits/${id}`, dto)).data,
  );
export const useAddVisitService = () =>
  useVisitMutation(
    async ({
      id,
      dto,
    }: {
      id: number;
      dto: { serviceId: number; toothNumber?: number; quantity?: number };
    }) => (await api.post<Visit>(`/visits/${id}/services`, dto)).data,
  );
export const useRemoveVisitService = () =>
  useVisitMutation(
    async ({ id, lineId }: { id: number; lineId: number }) =>
      (await api.delete<Visit>(`/visits/${id}/services/${lineId}`)).data,
  );
export const useCompleteVisit = () =>
  useVisitMutation(async (id: number) => (await api.post<Visit>(`/visits/${id}/complete`)).data);

export function usePatientTeeth(patientId: number, enabled = true) {
  return useQuery({
    queryKey: visitKeys.teeth(patientId),
    queryFn: async () => (await api.get<ToothState[]>(`/patients/${patientId}/teeth`)).data,
    enabled: enabled && patientId > 0,
  });
}

export function useToothHistory(patientId: number, tooth: number | null) {
  return useQuery({
    queryKey: visitKeys.history(patientId, tooth ?? 0),
    queryFn: async () =>
      (await api.get<ToothRecord[]>(`/patients/${patientId}/teeth/${tooth}/history`)).data,
    enabled: tooth !== null && patientId > 0,
  });
}

export function useSetTooth(patientId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      toothNumber: number;
      status: ToothStatus;
      visitId: number;
      note?: string;
    }) => (await api.post<ToothRecord>(`/patients/${patientId}/teeth`, dto)).data,
    onSuccess: (_r, dto) => {
      void queryClient.invalidateQueries({ queryKey: visitKeys.teeth(patientId) });
      void queryClient.invalidateQueries({
        queryKey: visitKeys.history(patientId, dto.toothNumber),
      });
    },
  });
}
