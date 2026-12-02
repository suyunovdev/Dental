import { Outlet, useMatches } from 'react-router';
import type { RouteHandle } from '@/pages/PlaceholderPage';
import ForbiddenPage from '@/pages/ForbiddenPage';
import { canAccess } from './access';
import { useAuth } from './useAuth';

/**
 * Ruxsat yo'q yo'lga URL orqali kirilsa — 403 sahifa (yo'naltirish yo'q, cheksiz aylanish bo'lmaydi).
 * Rollar route `handle` idan olinadi (routes.ts).
 */
export default function RequireRole() {
  const { user } = useAuth();
  const handle = useMatches().at(-1)?.handle as RouteHandle | undefined;

  if (user && handle && !canAccess(user.roles, handle.roles)) return <ForbiddenPage />;
  return <Outlet />;
}
