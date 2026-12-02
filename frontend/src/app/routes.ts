import type { ComponentType } from 'react';
import type { Role } from '@/api/auth';

export interface PageRoute {
  path: string;
  title: string;
  /** Kimga ochiq. Bo'sh massiv: hamma kirgan xodim. `null`: kirmagan foydalanuvchi yoki himoyasiz. */
  roles: Role[] | null;
  task: string;
  /** Sahifa tayyor bo'lsa: `() => import('@/pages/...')`. Yo'q bo'lsa "tez orada" sahifasi ochiladi. */
  page?: () => Promise<{ default: ComponentType }>;
}

/** arxitektura.md 5.1-jadval. Menyu (T-21) va yo'l himoyasi ham shu ro'yxatdan olinadi. */
export const pageRoutes: PageRoute[] = [
  {
    path: '/login',
    title: 'Kirish',
    roles: null,
    task: 'T-20',
    page: () => import('@/pages/auth/LoginPage'),
  },
  {
    path: '/change-password',
    title: 'Parolni almashtirish',
    roles: [],
    task: 'T-20',
    page: () => import('@/pages/auth/ChangePasswordPage'),
  },
  {
    path: '/dashboard',
    title: 'Bosh sahifa',
    roles: ['ADMIN'],
    task: 'T-51',
    page: () => import('@/pages/dashboard/DashboardPage'),
  },
  {
    path: '/calendar',
    title: 'Qabul taqvimi',
    roles: ['ADMIN', 'RECEPTIONIST', 'DOCTOR'],
    task: 'T-31',
    page: () => import('@/pages/calendar/CalendarPage'),
  },
  {
    path: '/queue',
    title: 'Bugungi navbat',
    roles: ['ADMIN', 'RECEPTIONIST'],
    task: 'T-33',
    page: () => import('@/pages/queue/QueuePage'),
  },
  {
    path: '/patients',
    title: 'Bemorlar',
    roles: [],
    task: 'T-22',
    page: () => import('@/pages/patients/PatientsRoute'),
  },
  {
    path: '/patients/:id',
    title: 'Bemor kartasi',
    roles: [],
    task: 'T-42',
    page: () => import('@/pages/patients/PatientCardPage'),
  },
  {
    path: '/doctor',
    title: 'Shifokor ish stoli',
    roles: ['DOCTOR'],
    task: 'T-43',
    page: () => import('@/pages/doctor/DoctorDeskPage'),
  },
  {
    path: '/visits/:id',
    title: 'Tashrif',
    roles: ['DOCTOR', 'ADMIN'],
    task: 'T-43',
    page: () => import('@/pages/visits/VisitPage'),
  },
  {
    path: '/cashier',
    title: 'Kassa',
    roles: ['CASHIER', 'ADMIN'],
    task: 'T-50',
    page: () => import('@/pages/cashier/CashierPage'),
  },
  {
    path: '/reports',
    title: 'Hisobotlar',
    roles: ['ADMIN', 'CASHIER'],
    task: 'T-51',
    page: () => import('@/pages/reports/ReportsPage'),
  },
  {
    path: '/staff',
    title: 'Xodimlar',
    roles: ['ADMIN'],
    task: 'T-24',
    page: () => import('@/pages/staff/StaffPage'),
  },
  {
    path: '/settings/chairs',
    title: 'Kreslolar',
    roles: ['ADMIN'],
    task: 'T-24',
    page: () => import('@/pages/settings/ChairsPage'),
  },
  {
    path: '/catalog',
    title: 'Xizmatlar va narxlar',
    roles: [],
    task: 'T-23',
    page: () => import('@/pages/catalog/CatalogPage'),
  },
  {
    path: '/dev/components',
    title: 'Komponentlar vitrini',
    roles: null,
    task: 'T-13',
    page: () => import('@/pages/dev/ComponentsShowcase'),
  },
];
