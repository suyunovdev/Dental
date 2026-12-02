import axios, { type AxiosError } from 'axios';

declare module 'axios' {
  interface InternalAxiosRequestConfig {
    _retry?: boolean;
  }
}

/** Yagona axios mijozi. Token faqat xotirada turadi (arxitektura.md Q4). */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 15_000,
});

let accessToken: string | null = null;
let refreshing: Promise<void> | null = null;
let onSessionExpired: () => void = () => {};
const NO_RETRY = ['/auth/login', '/auth/refresh'];
/** Token emas, kiritilgan parol xato: refresh qilish kerak emas (masalan, change-password). */
const NOT_TOKEN_ERRORS = ['INVALID_CREDENTIALS'];

export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** AuthProvider chaqiradi: refresh ham yiqilsa, sessiya holatini tozalaydi. */
export function setOnSessionExpired(fn: () => void) {
  onSessionExpired = fn;
}

/** Yangi access token oladi. Bir vaqtda bir nechta chaqiruv bo'lsa ham so'rov bitta ketadi. */
export function refreshAccessToken(): Promise<void> {
  refreshing ??= api
    .post<{ accessToken: string }>('/auth/refresh')
    .then((res) => setAccessToken(res.data.accessToken))
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(undefined, async (error: AxiosError<{ code?: string }>) => {
  const original = error.config;
  if (
    !original ||
    error.response?.status !== 401 ||
    original._retry ||
    NO_RETRY.includes(original.url ?? '') ||
    NOT_TOKEN_ERRORS.includes(error.response.data?.code ?? '')
  ) {
    throw error;
  }
  original._retry = true;
  try {
    await refreshAccessToken();
  } catch {
    onSessionExpired();
    throw error;
  }
  return api(original);
});

export const NETWORK_ERROR_MESSAGE = "Server bilan bog'lanib bo'lmadi";
export const TOO_MANY_REQUESTS_MESSAGE =
  "Juda ko'p urinish. Bir daqiqadan keyin qayta urinib ko'ring";

/**
 * Xatodan foydalanuvchiga ko'rsatiladigan matnni oladi:
 * backend javobidagi `message` (api.md 2-bo'lim), aks holda umumiy matn.
 */
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 429) return TOO_MANY_REQUESTS_MESSAGE;
    const message: unknown = error.response?.data?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  }
  return NETWORK_ERROR_MESSAGE;
}

/**
 * Faylni yuklab olish (Excel hisobotlar, T-51 3-band): token bilan blob, nom Content-Disposition'dan.
 * Xato javob ham blob bo'lib keladi — getErrorMessage o'qishi uchun JSON'ga aylantiriladi.
 */
export async function downloadFile(url: string, params?: Record<string, unknown>): Promise<void> {
  try {
    const res = await api.get<Blob>(url, { params, responseType: 'blob' });
    const cd = String(res.headers['content-disposition'] ?? '');
    const raw =
      /filename\*=UTF-8''([^;]+)/i.exec(cd)?.[1] ??
      /filename="?([^";]+)"?/i.exec(cd)?.[1] ??
      'hisobot.xlsx';
    const href = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = href;
    a.download = decodeURIComponent(raw);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  } catch (e) {
    if (axios.isAxiosError(e) && e.response?.data instanceof Blob) {
      try {
        e.response.data = JSON.parse(await e.response.data.text());
      } catch {
        // JSON bo'lmasa — umumiy xabar qoladi
      }
    }
    throw e;
  }
}
