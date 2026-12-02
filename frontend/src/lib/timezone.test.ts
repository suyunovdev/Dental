import { describe, expect, it } from 'vitest';
import { isClinicTimezone } from './timezone';

describe('isClinicTimezone', () => {
  it('Toshkent (UTC+5) — ha', () => {
    expect(isClinicTimezone('Asia/Tashkent')).toBe(true);
    expect(isClinicTimezone('Asia/Samarkand')).toBe(true);
  });

  it("boshqa zona — yo'q", () => {
    expect(isClinicTimezone('Europe/Moscow')).toBe(false);
    expect(isClinicTimezone('UTC')).toBe(false);
  });
});
