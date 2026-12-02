import type { ComponentType } from 'react';
import {
  AppstoreOutlined,
  CalendarOutlined,
  DashboardOutlined,
  DollarOutlined,
  LineChartOutlined,
  MedicineBoxOutlined,
  OrderedListOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { Role } from '@/api/auth';
import { canAccess } from '@/auth/access';
import { pageRoutes } from './routes';

export interface MenuItem {
  key: string;
  label: string;
  icon: ComponentType;
  path: string;
  roles: Role[];
}

/**
 * Menyu tartibi va ikonkalari (docs/dizayn/ekranlar.md, 2-bo'lim).
 * Sarlavha va rollar `routes.ts` dan olinadi: ruxsatlar bitta joyda turadi.
 */
const MENU: [path: string, icon: ComponentType][] = [
  ['/dashboard', DashboardOutlined],
  ['/calendar', CalendarOutlined],
  ['/queue', OrderedListOutlined],
  ['/doctor', MedicineBoxOutlined],
  ['/patients', UserOutlined],
  ['/cashier', DollarOutlined],
  ['/reports', LineChartOutlined],
  ['/catalog', AppstoreOutlined],
  ['/staff', TeamOutlined],
  ['/settings/chairs', SettingOutlined],
];

export const menuItems: MenuItem[] = MENU.map(([path, icon]) => {
  const route = pageRoutes.find((r) => r.path === path);
  if (!route) throw new Error(`routes.ts da ${path} yo'q`);
  return { key: path, label: route.title, icon, path, roles: route.roles ?? [] };
});

export function menuFor(userRoles: readonly Role[]): MenuItem[] {
  return menuItems.filter((item) => canAccess(userRoles, item.roles));
}

/** Joriy yo'lga mos menyu bandi: `/patients/12` → `/patients`. */
export function activeMenuKey(pathname: string): string | undefined {
  return menuItems
    .map((item) => item.path)
    .filter((path) => pathname === path || pathname.startsWith(`${path}/`))
    .sort((a, b) => b.length - a.length)[0];
}

// T-13 (lib/labels.ts, ROLE_MAP) main'ga tushgach, shu yerdan olinadi.
export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: 'Administrator (Rahbar)',
  RECEPTIONIST: 'Registrator',
  DOCTOR: 'Shifokor',
  CASHIER: 'Kassir',
};
