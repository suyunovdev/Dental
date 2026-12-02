import { Navigate } from 'react-router';
import { homePathFor } from './redirect';
import { useAuth } from './useAuth';

/** `/` — rol bo'yicha bosh sahifaga yo'naltirish (arxitektura.md 5.1). */
export default function RoleHome() {
  const { user } = useAuth();
  return <Navigate to={user ? homePathFor(user.roles) : '/login'} replace />;
}
