const timezone = 'Asia/Tashkent';
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const hourFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: timezone, hour: '2-digit', hourCycle: 'h23',
});

export function isReminderHour(now: Date): boolean {
  const hour = Number(hourFormatter.format(now));
  return hour >= 8 && hour < 21;
}

export function isReminderDue(startAt: Date, now: Date): boolean {
  const delta = startAt.getTime() - now.getTime();
  return delta >= 2 * 60 * 60_000 && delta <= 24 * 60 * 60_000;
}

export function formatReminder(input: {
  startAt: Date;
  clinicName: string;
  clinicPhone: string;
  doctorName: string;
  patientName: string;
  sharedChat: boolean;
}): string {
  const date = dateFormatter.format(input.startAt).replaceAll('/', '.');
  const time = timeFormatter.format(input.startAt);
  const patient = input.sharedChat ? `Bemor: ${input.patientName}.\n` : '';
  return `${patient}Assalomu alaykum! ${date} kuni soat ${time} da ${input.clinicName} klinikasida qabulingiz bor (shifokor: ${input.doctorName}). O'zgartirish uchun: ${input.clinicPhone}`;
}
