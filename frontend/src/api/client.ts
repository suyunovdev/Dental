import axios from 'axios';

/**
 * Yagona axios mijozi. Token va 401 → refresh interceptor'lari T-20 da qo'shiladi.
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 15_000,
});

export const NETWORK_ERROR_MESSAGE = "Server bilan bog'lanib bo'lmadi";

/**
 * Xatodan foydalanuvchiga ko'rsatiladigan matnni oladi:
 * backend javobidagi `message` (api.md 2-bo'lim), aks holda umumiy matn.
 */
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (typeof message === 'string' && message.trim()) return message;
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  }
  return NETWORK_ERROR_MESSAGE;
}
