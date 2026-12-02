import { useNavigate } from 'react-router';
import type { Role } from '@/api/auth';
import { useAuth } from '@/auth/useAuth';
import { PatientsPage } from './PatientsPage';

/** Bir nechta roli bor xodim uchun eng keng huquqli rol olinadi. */
const ROLE_PRIORITY: Role[] = ['ADMIN', 'RECEPTIONIST', 'DOCTOR', 'CASHIER'];

export default function PatientsRoute() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const role = ROLE_PRIORITY.find((r) => user?.roles.includes(r)) ?? 'CASHIER';

  return (
    <PatientsPage currentUserRole={role} onOpenPatientCard={(id) => navigate(`/patients/${id}`)} />
  );
}
