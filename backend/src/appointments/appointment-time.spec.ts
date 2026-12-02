import { describe, expect, it } from 'vitest';
import { assertAppointmentTime, assertDateRange, assertWithinWorkingHours } from './appointment-time.js';

describe('qabul vaqti', () => {
  const now = new Date('2026-12-01T03:00:00Z');
  const start = new Date('2026-12-03T05:00:00Z');
  const end = new Date('2026-12-03T05:30:00Z');

  it('30 daqiqa va ish soati ichida qabul qilinadi', () => {
    expect(() => assertAppointmentTime(start, end, now)).not.toThrow();
    expect(() => assertWithinWorkingHours(start, end, { weekday: 4, startMinute: 540, endMinute: 1080 })).not.toThrow();
  });

  it.each([5, 11, 245])('%i daqiqalik qabul rad etiladi', (minutes) => {
    expect(() => assertAppointmentTime(start, new Date(start.getTime() + minutes * 60_000), now)).toThrow();
  });

  it.each([10, 240])('%i daqiqalik chegaradagi qabul ruxsat etiladi', (minutes) => {
    expect(() => assertAppointmentTime(start, new Date(start.getTime() + minutes * 60_000), now)).not.toThrow();
  });

  it('o‘tgan kun va 90 kundan keyin rad etiladi', () => {
    expect(() => assertAppointmentTime(new Date('2026-11-30T05:00:00Z'), end, now)).toThrow();
    expect(() => assertAppointmentTime(new Date('2027-04-01T05:00:00Z'), new Date('2027-04-01T05:30:00Z'), now)).toThrow();
  });

  it('ish jadvalidan tashqari vaqt rad etiladi', () => {
    expect(() => assertWithinWorkingHours(start, end, null)).toThrow();
    expect(() => assertWithinWorkingHours(start, end, { weekday: 4, startMinute: 660, endMinute: 1080 })).toThrow();
  });

  it('ro‘yxat oraliği 31 kundan oshmaydi', () => {
    expect(() => assertDateRange('2026-12-01T00:00:00Z', '2027-02-01T00:00:00Z')).toThrow();
  });

  it('aniq 31 kun ruxsat, 31 kun va 1 ms rad etiladi', () => {
    expect(() => assertDateRange('2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z')).not.toThrow();
    expect(() => assertDateRange('2026-12-01T00:00:00Z', '2027-01-01T00:00:00.001Z')).toThrow();
  });
});
