import { BadRequestException, UnprocessableEntityException } from '@nestjs/common';

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit',
});
const weekdayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Tashkent', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function tashkentDay(date: Date): string {
  const parts = dayFormatter.formatToParts(date);
  const part = (key: string) => parts.find((item) => item.type === key)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function tashkentWeekdayAndMinute(date: Date): { weekday: number; minute: number } {
  const parts = weekdayFormatter.formatToParts(date);
  const part = (key: string) => parts.find((item) => item.type === key)?.value ?? '';
  const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(part('weekday')) + 1;
  return { weekday, minute: Number(part('hour')) * 60 + Number(part('minute')) };
}

function invalidTime(message: string): never {
  throw new UnprocessableEntityException({ statusCode: 422, code: 'INVALID_APPOINTMENT_TIME', message });
}

export function assertAppointmentTime(startAt: Date, endAt: Date, now = new Date()): void {
  if (!Number.isFinite(startAt.getTime()) || !Number.isFinite(endAt.getTime())) {
    invalidTime('Sana noto‘g‘ri');
  }
  const duration = (endAt.getTime() - startAt.getTime()) / 60_000;
  if (duration < 10 || duration > 240 || duration % 5 !== 0) {
    invalidTime('Qabul davomiyligi 10-240 daqiqa va 5 ga karrali bo‘lishi kerak');
  }
  const startDay = tashkentDay(startAt);
  if (startDay < tashkentDay(now)) invalidTime('O‘tgan kunga qabul yozib bo‘lmaydi');
  const lastDay = new Date(now);
  lastDay.setUTCDate(lastDay.getUTCDate() + 90);
  if (startDay > tashkentDay(lastDay)) invalidTime('90 kundan uzoqqa qabul yozib bo‘lmaydi');
  if (tashkentDay(endAt) !== startDay) invalidTime('Qabul bir kunda tugashi kerak');
}

export function assertDateRange(from: string, to: string): { from: Date; to: Date } {
  const first = new Date(from);
  const last = new Date(to);
  if (!Number.isFinite(first.getTime()) || !Number.isFinite(last.getTime()) ||
      last <= first || last.getTime() - first.getTime() > 31 * 86_400_000) {
    throw new BadRequestException({ statusCode: 400, code: 'INVALID_DATE_RANGE', message: 'Oraliq 31 kundan oshmasligi kerak' });
  }
  return { from: first, to: last };
}

export function assertWithinWorkingHours(
  startAt: Date, endAt: Date, schedule: { weekday: number; startMinute: number; endMinute: number } | null,
): void {
  const start = tashkentWeekdayAndMinute(startAt);
  const end = tashkentWeekdayAndMinute(endAt);
  if (!schedule || schedule.weekday !== start.weekday || end.weekday !== start.weekday ||
      start.minute < schedule.startMinute || end.minute > schedule.endMinute) {
    throw new UnprocessableEntityException({
      statusCode: 422, code: 'OUTSIDE_WORKING_HOURS', message: 'Shifokorning ish vaqtidan tashqari',
    });
  }
}
