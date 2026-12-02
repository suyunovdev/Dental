import type { Role } from '@/api/auth';

/** arxitektura.md 5.1: kirgandan keyin rol bo'yicha bosh sahifa, tartib muhim. */
const HOME_BY_ROLE: [Role, string][] = [
  ['ADMIN', '/dashboard'],
  ['DOCTOR', '/doctor'],
  ['RECEPTIONIST', '/calendar'],
  ['CASHIER', '/cashier'],
];

export function homePathFor(roles: readonly Role[]): string {
  return HOME_BY_ROLE.find(([role]) => roles.includes(role))?.[1] ?? '/patients';
}

/** `next` faqat ichki yo'l bo'lsa qaytadi: `/` bilan boshlanadi, `//` yoki `/\` bilan emas. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return null;
  return next;
}
