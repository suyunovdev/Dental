import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Role } from './auth';
import { api } from './client';
import type { components } from './schema';

/** Xodimlar API (api.md 4.2, T-17). Tiplar backend Swagger'idan (schema.d.ts). */
export type User = components['schemas']['UserDto'];
export type DoctorShort = components['schemas']['DoctorShortDto'];
export type CreateUserDto = components['schemas']['CreateUserDto'];
export type UpdateUserDto = components['schemas']['UpdateUserDto'];

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface UserListParams {
  search?: string;
  role?: Role;
  isActive?: boolean;
  page: number;
  pageSize: number;
}

const http = {
  list: async (params: UserListParams) =>
    (await api.get<Paginated<User>>('/users', { params })).data,
  create: async (dto: CreateUserDto) => (await api.post<User>('/users', dto)).data,
  update: async (id: number, dto: UpdateUserDto) =>
    (await api.patch<User>(`/users/${id}`, dto)).data,
  block: async (id: number) => (await api.post<User>(`/users/${id}/block`)).data,
  unblock: async (id: number) => (await api.post<User>(`/users/${id}/unblock`)).data,
  resetPassword: async (id: number, newPassword: string) => {
    await api.post(`/users/${id}/reset-password`, { newPassword });
  },
  doctors: async () => (await api.get<DoctorShort[]>('/doctors')).data,
};

const usersApi = http;

export const userKeys = {
  all: ['users'] as const,
  doctors: ['doctors'] as const,
  list: (params: UserListParams) => ['users', params] as const,
};

export function useUsers(params: UserListParams) {
  return useQuery({
    queryKey: userKeys.list(params),
    queryFn: () => usersApi.list(params),
    placeholderData: keepPreviousData,
  });
}

/** Faol shifokorlar (taqvim, qabul oynasi, filtrlar uchun) */
export function useDoctors() {
  return useQuery({ queryKey: userKeys.doctors, queryFn: usersApi.doctors, staleTime: 5 * 60_000 });
}

function useUsersMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: userKeys.doctors });
    },
  });
}

export const useCreateUser = () => useUsersMutation((dto: CreateUserDto) => usersApi.create(dto));
export const useUpdateUser = () =>
  useUsersMutation(({ id, dto }: { id: number; dto: UpdateUserDto }) => usersApi.update(id, dto));
export const useBlockUser = () => useUsersMutation((id: number) => usersApi.block(id));
export const useUnblockUser = () => useUsersMutation((id: number) => usersApi.unblock(id));
export const useResetPassword = () =>
  useUsersMutation(({ id, newPassword }: { id: number; newPassword: string }) =>
    usersApi.resetPassword(id, newPassword),
  );

/** Vaqtinchalik parol: 12 belgi, chalkashadigan harflarsiz (0/O, 1/l/I). */
export function generateTempPassword(length = 12): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}
