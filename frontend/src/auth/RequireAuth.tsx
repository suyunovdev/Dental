import { Navigate, Outlet, useLocation } from 'react-router';
import FullScreenSpin from '@/components/FullScreenSpin';
import { useAuth } from './useAuth';

/** Kirmagan → /login?next=...; parolni almashtirishi shart bo'lsa → /change-password. */
export default function RequireAuth() {
  const { status, user, loggedOut } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullScreenSpin />;

  if (status === 'anonymous' || !user) {
    if (loggedOut) return <Navigate to="/login" replace />;
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  return <Outlet />;
}
