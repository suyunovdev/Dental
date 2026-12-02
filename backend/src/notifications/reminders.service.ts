import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { AppointmentStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TelegramGateway } from './telegram.gateway.js';
import { formatReminder, isReminderDue, isReminderHour } from './reminder-rules.js';

const reminderInclude = {
  patient: { select: { firstName: true, lastName: true, middleName: true, telegramChatId: true } },
  doctor: { select: { fullName: true } },
} as const;

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);
  private readonly clinicName: string;
  private readonly clinicPhone: string;

  constructor(private readonly prisma: PrismaService, private readonly telegram: TelegramGateway,
    config: ConfigService) {
    this.clinicName = config.get<string>('CLINIC_NAME') ?? '';
    this.clinicPhone = config.get<string>('CLINIC_PHONE') ?? '';
  }

  @Cron('0 */15 * * * *', { timeZone: 'Asia/Tashkent', waitForCompletion: true })
  async sendDueReminders(now = new Date()): Promise<void> {
    if (!this.telegram.enabled || !isReminderHour(now)) return;
    const from = new Date(now.getTime() + 2 * 60 * 60_000);
    const to = new Date(now.getTime() + 24 * 60 * 60_000);
    const due = await this.prisma.appointment.findMany({
      where: {
        status: AppointmentStatus.SCHEDULED,
        reminderSentAt: null,
        startAt: { gte: from, lte: to },
        patient: { telegramChatId: { not: null } },
      },
      select: { id: true },
      orderBy: { startAt: 'asc' },
    });
    for (const item of due) {
      try {
        const claimed = await this.prisma.$transaction(async (tx) => {
          // Boshqa worker shu qabulni olayotgan bo‘lsa, SKIP LOCKED uni tashlab o‘tadi.
          const locked = await tx.$queryRaw<Array<{ id: number }>>`
            SELECT id FROM "Appointment"
            WHERE id = ${item.id} AND status = 'SCHEDULED' AND "reminderSentAt" IS NULL
            FOR UPDATE SKIP LOCKED
          `;
          if (!locked.length) return;
          const appointment = await tx.appointment.findUnique({ where: { id: item.id }, include: reminderInclude });
          if (!appointment || appointment.status !== AppointmentStatus.SCHEDULED ||
              appointment.reminderSentAt || !isReminderDue(appointment.startAt, now)) return;
          const chatId = appointment.patient.telegramChatId;
          if (!chatId?.trim()) return;
          const sharedChat = await tx.patient.count({ where: { telegramChatId: chatId } }) > 1;
          const text = formatReminder({
            startAt: appointment.startAt,
            clinicName: this.clinicName,
            clinicPhone: this.clinicPhone,
            doctorName: appointment.doctor.fullName,
            patientName: [appointment.patient.lastName, appointment.patient.firstName,
              appointment.patient.middleName].filter(Boolean).join(' '),
            sharedChat,
          });
          await tx.appointment.update({ where: { id: item.id }, data: { reminderSentAt: new Date() } });
          return { chatId, text };
        });
        // Telegram tarmoq so'rovi tranzaksiyadan tashqarida: yuborish sekinlashsa
        // ham band qilingan qabul keyingi cron yoki boshqa workerga o'tmaydi.
        // Xato bo'lsa belgi saqlanadi: at-most-once, avtomatik qayta yuborish yo'q.
        if (claimed) await this.telegram.sendMessage(claimed.chatId, claimed.text);
      } catch (error) {
        this.logger.error(`Qabul ${item.id} eslatmasi yuborilmadi: ${String(error)}`);
      }
    }
  }
}
