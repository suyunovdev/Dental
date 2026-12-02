import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import type { CreateUserDto, Paginated, UpdateUserDto, User, UserListParams } from './users';

/**
 * T-17 tayyor bo'lguncha soxta xodimlar (backend seed bilan bir xil loginlar).
 * Xatolar backend shaklida (api.md 2-bo'lim) qaytadi, shuning uchun getErrorMessage o'zgarmaydi.
 */
const INITIAL: User[] = [
  {
    id: 1,
    fullName: 'Adminbek Rahbarov',
    username: 'admin',
    phone: '+998901000001',
    roles: ['ADMIN'],
    isActive: true,
    specialty: null,
    color: null,
    sharePercent: null,
    createdAt: '2026-11-20T05:00:00.000Z',
  },
  {
    id: 2,
    fullName: 'Munira Registratorova',
    username: 'receptionist',
    phone: '+998901000002',
    roles: ['RECEPTIONIST'],
    isActive: true,
    specialty: null,
    color: null,
    sharePercent: null,
    createdAt: '2026-11-20T05:05:00.000Z',
  },
  {
    id: 3,
    fullName: 'Kamola Kassirova',
    username: 'cashier',
    phone: '+998901000003',
    roles: ['CASHIER'],
    isActive: true,
    specialty: null,
    color: null,
    sharePercent: null,
    createdAt: '2026-11-20T05:10:00.000Z',
  },
  {
    id: 4,
    fullName: 'Dr. Jasur Aliyev',
    username: 'dr_jasur',
    phone: '+998901000004',
    roles: ['DOCTOR'],
    isActive: true,
    specialty: 'Terapevt',
    color: '#0F766E',
    sharePercent: 40,
    createdAt: '2026-11-20T05:15:00.000Z',
  },
  {
    id: 5,
    fullName: 'Dr. Nodira Karimova',
    username: 'dr_nodira',
    phone: '+998901000005',
    roles: ['DOCTOR'],
    isActive: true,
    specialty: 'Ortodont',
    color: '#6D28D9',
    sharePercent: 45,
    createdAt: '2026-11-20T05:20:00.000Z',
  },
  {
    id: 6,
    fullName: 'Dr. Bobur Umidov',
    username: 'dr_bobur',
    phone: null,
    roles: ['DOCTOR', 'ADMIN'],
    isActive: false,
    specialty: 'Jarroh',
    color: '#BE123C',
    sharePercent: 50,
    createdAt: '2026-11-20T05:25:00.000Z',
  },
];

let store: User[] = structuredClone(INITIAL);

export function resetMockUsers() {
  store = structuredClone(INITIAL);
}

const delay = () => new Promise((r) => setTimeout(r, 250));

function fail(status: number, code: string, message: string): never {
  const response = {
    data: { statusCode: status, code, message },
    status,
    statusText: code,
    headers: {},
    config: { headers: new AxiosHeaders() },
  } as AxiosResponse;
  throw new AxiosError(message, String(status), undefined, undefined, response);
}

function find(id: number): User {
  const user = store.find((u) => u.id === id);
  if (!user) fail(404, 'NOT_FOUND', 'Xodim topilmadi');
  return user;
}

const activeAdmins = () => store.filter((u) => u.isActive && u.roles.includes('ADMIN'));

export async function list(params: UserListParams): Promise<Paginated<User>> {
  await delay();
  const q = params.search?.trim().toLowerCase();
  const filtered = store.filter(
    (u) =>
      (!q ||
        u.fullName.toLowerCase().includes(q) ||
        u.username.includes(q) ||
        u.phone?.includes(q)) &&
      (!params.role || u.roles.includes(params.role)) &&
      (params.isActive === undefined || u.isActive === params.isActive),
  );
  const start = (params.page - 1) * params.pageSize;
  return {
    items: filtered.slice(start, start + params.pageSize),
    total: filtered.length,
    page: params.page,
    pageSize: params.pageSize,
  };
}

export async function create(dto: CreateUserDto): Promise<User> {
  await delay();
  const username = dto.username.trim().toLowerCase();
  if (store.some((u) => u.username === username)) fail(409, 'CONFLICT', 'Bu login band');
  const user: User = {
    id: Math.max(0, ...store.map((u) => u.id)) + 1,
    fullName: dto.fullName.trim(),
    username,
    phone: dto.phone ?? null,
    roles: dto.roles,
    isActive: true,
    specialty: dto.specialty ?? null,
    color: dto.color ?? null,
    sharePercent: dto.sharePercent ?? null,
    createdAt: new Date().toISOString(),
  };
  store = [...store, user];
  return user;
}

export async function update(id: number, dto: UpdateUserDto): Promise<User> {
  await delay();
  const current = find(id);
  if (
    dto.roles &&
    current.isActive &&
    current.roles.includes('ADMIN') &&
    !dto.roles.includes('ADMIN') &&
    activeAdmins().length === 1
  ) {
    fail(422, 'LAST_ADMIN', "Oxirgi faol administratordan ADMIN rolini olib bo'lmaydi");
  }
  const updated = { ...current, ...dto };
  store = store.map((u) => (u.id === id ? updated : u));
  return updated;
}

export async function block(id: number): Promise<User> {
  await delay();
  const current = find(id);
  if (current.roles.includes('ADMIN') && activeAdmins().length === 1 && current.isActive) {
    fail(422, 'LAST_ADMIN', "Oxirgi faol administratorni bloklab bo'lmaydi");
  }
  const updated = { ...current, isActive: false };
  store = store.map((u) => (u.id === id ? updated : u));
  return updated;
}

export async function unblock(id: number): Promise<User> {
  await delay();
  const updated = { ...find(id), isActive: true };
  store = store.map((u) => (u.id === id ? updated : u));
  return updated;
}

export async function resetPassword(id: number, newPassword: string): Promise<void> {
  await delay();
  find(id);
  if (newPassword.length < 8)
    fail(400, 'VALIDATION_ERROR', "Parol kamida 8 belgidan iborat bo'lsin");
}
