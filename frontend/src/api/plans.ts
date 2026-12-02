import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { components } from './schema';

/** Davolash rejasi (api.md 4.9, T-39) */
export type TreatmentPlan = components['schemas']['TreatmentPlanDto'];
export type PlanItem = components['schemas']['PlanItemDto'];
export type CreatePlanDto = components['schemas']['CreatePlanDto'];
export type CreatePlanItemDto = components['schemas']['CreatePlanItemDto'];
export type UpdatePlanDto = components['schemas']['UpdatePlanDto'];
export type UpdatePlanItemDto = components['schemas']['UpdatePlanItemDto'];

export const planKeys = { patient: (patientId: number) => ['treatment-plans', patientId] as const };

export function usePatientPlans(patientId: number, enabled = true) {
  return useQuery({
    queryKey: planKeys.patient(patientId),
    queryFn: async () =>
      (await api.get<TreatmentPlan[]>(`/patients/${patientId}/treatment-plans`)).data,
    enabled: enabled && patientId > 0,
  });
}

/** Har mutatsiya yangilangan rejani qaytaradi — ro'yxat keshida o'sha reja almashtiriladi */
function usePlanMutation<TVars>(patientId: number, fn: (vars: TVars) => Promise<TreatmentPlan>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (plan) => {
      queryClient.setQueryData<TreatmentPlan[]>(planKeys.patient(patientId), (list) =>
        list?.some((p) => p.id === plan.id)
          ? list.map((p) => (p.id === plan.id ? plan : p))
          : [plan, ...(list ?? [])],
      );
    },
  });
}

export const useCreatePlan = (patientId: number) =>
  usePlanMutation(
    patientId,
    async (dto: CreatePlanDto) =>
      (await api.post<TreatmentPlan>(`/patients/${patientId}/treatment-plans`, dto)).data,
  );
export const useUpdatePlan = (patientId: number) =>
  usePlanMutation(
    patientId,
    async ({ id, dto }: { id: number; dto: UpdatePlanDto }) =>
      (await api.patch<TreatmentPlan>(`/treatment-plans/${id}`, dto)).data,
  );
export const useAddPlanItem = (patientId: number) =>
  usePlanMutation(
    patientId,
    async ({ id, dto }: { id: number; dto: CreatePlanItemDto }) =>
      (await api.post<TreatmentPlan>(`/treatment-plans/${id}/items`, dto)).data,
  );
export const useUpdatePlanItem = (patientId: number) =>
  usePlanMutation(
    patientId,
    async ({ id, itemId, dto }: { id: number; itemId: number; dto: UpdatePlanItemDto }) =>
      (await api.patch<TreatmentPlan>(`/treatment-plans/${id}/items/${itemId}`, dto)).data,
  );
