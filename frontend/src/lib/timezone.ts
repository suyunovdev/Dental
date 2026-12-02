import { CLINIC_TZ } from './dayjs';

/** Brauzer vaqt zonasi klinikaniki (Asia/Tashkent) bilan bir xilmi. */
export function isClinicTimezone(
  tz: string | undefined = Intl.DateTimeFormat().resolvedOptions().timeZone,
): boolean {
  return tz === CLINIC_TZ || tz === 'Asia/Samarkand';
}
