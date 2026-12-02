import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { toTashkentParts } from '../common/time.js';
import { Role } from '../generated/prisma/client.js';
import type { ScheduleDayDto } from './dto/schedule-day.dto.js';

export interface ScheduleDay {
  weekday: number;
  isWorking: boolean;
  startTime: string | null;
  endTime: string | null;
}

const WEEKDAY_NAMES = ['', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const toHHmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

const invalid = (message: string, details?: unknown) =>
  new AppException(ErrorCode.VALIDATION_ERROR, HttpStatus.BAD_REQUEST, message, details);

@Injectable()
export class ScheduleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async getDoctor(doctorId: number) {
    const doctor = await this.prisma.user.findUnique({ where: { id: doctorId } });
    if (!doctor || !doctor.roles.includes(Role.DOCTOR)) {
      throw new AppException(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Shifokor topilmadi');
    }
    return doctor;
  }

  /** api.md 4.3: doim 7 ta kun, ishlamaydigan kunlar isWorking: false */
  async getSchedule(doctorId: number): Promise<ScheduleDay[]> {
    await this.getDoctor(doctorId);
    const rows = await this.prisma.doctorSchedule.findMany({ where: { doctorId } });
    return [1, 2, 3, 4, 5, 6, 7].map((weekday) => {
      const row = rows.find((r) => r.weekday === weekday);
      return row
        ? { weekday, isWorking: true, startTime: toHHmm(row.startMinute), endTime: toHHmm(row.endMinute) }
        : { weekday, isWorking: false, startTime: null, endTime: null };
    });
  }

  /** Butun hafta almashtiriladi: ishlamaydigan kun qatori o'chiriladi */
  async setSchedule(doctorId: number, days: ScheduleDayDto[], actorId: number, ip?: string) {
    await this.getDoctor(doctorId);
    const weekdays = days.map((d) => d.weekday).sort((a, b) => a - b);
    if (days.length !== 7 || weekdays.join() !== '1,2,3,4,5,6,7') {
      throw invalid("Jadvalda haftaning 7 kuni (1–7) bir martadan bo'lishi kerak");
    }
    const working = days.filter((d) => d.isWorking);
    for (const d of working) {
      if (!d.startTime || !d.endTime) throw invalid(`${WEEKDAY_NAMES[d.weekday]}: vaqt kiritilmagan`);
      const start = toMinutes(d.startTime);
      const end = toMinutes(d.endTime);
      if (start % 5 !== 0 || end % 5 !== 0) {
        throw invalid(`${WEEKDAY_NAMES[d.weekday]}: vaqt 5 daqiqa qadam bilan bo'lsin`);
      }
      if (start >= end) {
        throw invalid(`${WEEKDAY_NAMES[d.weekday]}: boshlanish tugashdan oldin bo'lsin`);
      }
    }
    const before = await this.getSchedule(doctorId);
    await this.prisma.$transaction([
      this.prisma.doctorSchedule.deleteMany({ where: { doctorId } }),
      this.prisma.doctorSchedule.createMany({
        data: working.map((d) => ({
          doctorId,
          weekday: d.weekday,
          startMinute: toMinutes(d.startTime!),
          endMinute: toMinutes(d.endTime!),
        })),
      }),
    ]);
    const after = await this.getSchedule(doctorId);
    await this.audit.log({
      actorId,
      action: 'UPDATE',
      entity: 'DoctorSchedule',
      entityId: doctorId,
      summary: 'Shifokor ish jadvali yangilandi',
      before: { days: before } as Record<string, unknown>,
      after: { days: after } as Record<string, unknown>,
      ip,
    });
    return after;
  }

  /**
   * Qabul shifokorning ish vaqti ichidami (T-28 shu metodni chaqiradi).
   * Toshkent vaqtida bitta kun ichida, o'sha hafta kuni ishlaydi va [start, end] oralig'ida bo'lishi shart.
   */
  async assertWithinWorkingHours(doctorId: number, startAt: Date, endAt: Date): Promise<void> {
    const start = toTashkentParts(startAt);
    const end = toTashkentParts(endAt);
    const sameDay = start.date === end.date;
    const row = await this.prisma.doctorSchedule.findUnique({
      where: { doctorId_weekday: { doctorId, weekday: start.weekday } },
    });
    const workingHours = row ? `${toHHmm(row.startMinute)}–${toHHmm(row.endMinute)}` : null;
    if (
      !sameDay ||
      endAt <= startAt ||
      !row ||
      start.minuteOfDay < row.startMinute ||
      end.minuteOfDay > row.endMinute
    ) {
      throw new AppException(
        ErrorCode.OUTSIDE_WORKING_HOURS,
        HttpStatus.UNPROCESSABLE_ENTITY,
        workingHours
          ? `Shifokor bu vaqtda ishlamaydi. ${WEEKDAY_NAMES[start.weekday]} ish vaqti: ${workingHours}`
          : `Shifokor ${WEEKDAY_NAMES[start.weekday].toLowerCase()} kuni ishlamaydi`,
        { weekday: start.weekday, workingHours },
      );
    }
  }
}
