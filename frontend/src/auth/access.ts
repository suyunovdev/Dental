import type { Role } from '@/api/auth';

/**
 * Yo'l rollari: `null` — himoyasiz, `[]` — hamma kirgan xodim, aks holda shu rollardan biri.
 * Bir nechta roli bor xodim hamma rollarining bo'limlarini ko'radi.
 */
export function canAccess(userRoles: readonly Role[], routeRoles: readonly Role[] | null): boolean {
  if (routeRoles === null || routeRoles.length === 0) return true;
  return routeRoles.some((role) => userRoles.includes(role));
}
