import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import type { operations } from './schema';

export type Health =
  operations['HealthController_check']['responses'][200]['content']['application/json'];

export async function getHealth(): Promise<Health> {
  const { data } = await api.get<Health>('/health');
  return data;
}

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
  });
}
