import { describe, expect, it } from 'vitest';
import { homePathFor, safeNext } from './redirect';

describe('homePathFor', () => {
  it("rol bo'yicha bosh sahifa", () => {
    expect(homePathFor(['ADMIN'])).toBe('/dashboard');
    expect(homePathFor(['DOCTOR'])).toBe('/doctor');
    expect(homePathFor(['RECEPTIONIST'])).toBe('/calendar');
    expect(homePathFor(['CASHIER'])).toBe('/cashier');
  });

  it("bir nechta rolda tartib bo'yicha birinchisi", () => {
    expect(homePathFor(['CASHIER', 'DOCTOR'])).toBe('/doctor');
    expect(homePathFor(['RECEPTIONIST', 'ADMIN'])).toBe('/dashboard');
  });
});

describe('safeNext', () => {
  it("ichki yo'lni qaytaradi", () => {
    expect(safeNext('/patients?page=2')).toBe('/patients?page=2');
  });

  it("tashqi va noto'g'ri yo'llarni rad etadi", () => {
    for (const bad of [
      null,
      undefined,
      '',
      'patients',
      '//evil.uz',
      '/\\evil.uz',
      'https://evil.uz',
    ]) {
      expect(safeNext(bad)).toBeNull();
    }
  });
});
