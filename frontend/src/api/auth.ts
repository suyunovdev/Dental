import { api } from './client';
import type { components } from './schema';

export type Me = components['schemas']['MeDto'];
export type Role = Me['roles'][number];
export type LoginDto = components['schemas']['LoginDto'];
export type LoginResponse = components['schemas']['LoginResponseDto'];
export type ChangePasswordDto = components['schemas']['ChangePasswordDto'];

export async function login(dto: LoginDto): Promise<LoginResponse> {
  return (await api.post<LoginResponse>('/auth/login', dto)).data;
}

export async function getMe(): Promise<Me> {
  return (await api.get<Me>('/auth/me')).data;
}

export async function logout(): Promise<void> {
  await api.post('/auth/logout');
}

export async function changePassword(dto: ChangePasswordDto): Promise<void> {
  await api.post('/auth/change-password', dto);
}
