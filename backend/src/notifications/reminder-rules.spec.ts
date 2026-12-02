import { describe, expect, it } from 'vitest';
import { formatReminder, isReminderDue, isReminderHour } from './reminder-rules.js';

describe('T-52 eslatma qoidalari', () => {
  it('faqat Toshkent 08:00-20:59 orasida yuboradi', () => {
    expect(isReminderHour(new Date('2026-12-03T02:59:00Z'))).toBe(false);
    expect(isReminderHour(new Date('2026-12-03T03:00:00Z'))).toBe(true);
    expect(isReminderHour(new Date('2026-12-03T15:59:00Z'))).toBe(true);
    expect(isReminderHour(new Date('2026-12-03T16:00:00Z'))).toBe(false);
  });

  it('2-24 soat chegaralariga amal qiladi', () => {
    const now = new Date('2026-12-03T08:00:00Z');
    expect(isReminderDue(new Date(now.getTime() + 2 * 60 * 60_000), now)).toBe(true);
    expect(isReminderDue(new Date(now.getTime() + 24 * 60 * 60_000), now)).toBe(true);
    expect(isReminderDue(new Date(now.getTime() + 2 * 60 * 60_000 - 1), now)).toBe(false);
    expect(isReminderDue(new Date(now.getTime() + 24 * 60 * 60_000 + 1), now)).toBe(false);
  });

  it('oilaviy chatda bemor ismini qo‘shadi', () => {
    const text = formatReminder({ startAt: new Date('2026-12-03T05:30:00Z'),
      clinicName: 'Test', clinicPhone: '+998901234567', doctorName: 'Doktor',
      patientName: 'Ali Valiyev', sharedChat: true });
    expect(text).toContain('Bemor: Ali Valiyev.');
    expect(text).toContain('03.12.2026 kuni soat 10:30');
    expect(text).toContain('+998901234567');
  });
});
