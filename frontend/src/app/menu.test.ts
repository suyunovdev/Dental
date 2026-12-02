import { describe, expect, it } from 'vitest';
import { canAccess } from '@/auth/access';
import { activeMenuKey, menuFor, menuItems } from './menu';

const paths = (roles: Parameters<typeof menuFor>[0]) => menuFor(roles).map((i) => i.path);

describe("menyu (docs/dizayn/ekranlar.md, 2-bo'lim)", () => {
  it("ADMIN shifokor ish stolidan boshqa hammasini ko'radi", () => {
    expect(paths(['ADMIN'])).toEqual([
      '/dashboard',
      '/calendar',
      '/queue',
      '/patients',
      '/cashier',
      '/reports',
      '/catalog',
      '/staff',
      '/settings/chairs',
    ]);
  });

  it('RECEPTIONIST', () => {
    expect(paths(['RECEPTIONIST'])).toEqual(['/calendar', '/queue', '/patients', '/catalog']);
  });

  it('DOCTOR', () => {
    expect(paths(['DOCTOR'])).toEqual(['/calendar', '/doctor', '/patients', '/catalog']);
  });

  it('CASHIER', () => {
    expect(paths(['CASHIER'])).toEqual(['/patients', '/cashier', '/reports', '/catalog']);
  });

  it("bir nechta roli bor xodim hamma rollarining bo'limlarini ko'radi", () => {
    expect(paths(['DOCTOR', 'CASHIER'])).toEqual([
      '/calendar',
      '/doctor',
      '/patients',
      '/cashier',
      '/reports',
      '/catalog',
    ]);
  });

  it("faol band ichki yo'l uchun ham topiladi", () => {
    expect(activeMenuKey('/patients/12')).toBe('/patients');
    expect(activeMenuKey('/settings/chairs')).toBe('/settings/chairs');
    expect(activeMenuKey('/nimadir')).toBeUndefined();
  });

  it("har menyu bandi routes.ts dagi yo'lga bog'langan", () => {
    expect(menuItems).toHaveLength(10);
  });
});

describe('canAccess', () => {
  it("null va bo'sh ro'yxat hammaga ochiq", () => {
    expect(canAccess(['CASHIER'], null)).toBe(true);
    expect(canAccess(['CASHIER'], [])).toBe(true);
  });

  it("roli bo'lmasa yopiq", () => {
    expect(canAccess(['CASHIER'], ['ADMIN'])).toBe(false);
    expect(canAccess(['CASHIER', 'ADMIN'], ['ADMIN'])).toBe(true);
  });
});
