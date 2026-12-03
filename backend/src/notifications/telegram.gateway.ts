import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Bot, Keyboard } from 'grammy';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizePhone } from '../common/phone.js';

export type ContactLinkResult = 'LINKED' | 'WRONG_CONTACT' | 'INVALID_PHONE' | 'NOT_FOUND';

@Injectable()
export class TelegramGateway implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramGateway.name);
  private readonly bot: Bot | null;
  private readonly token: string | null;

  constructor(private readonly prisma: PrismaService, config: ConfigService) {
    const token = config.get<string>('TELEGRAM_BOT_TOKEN')?.trim();
    this.token = token || null;
    this.bot = token ? new Bot(token) : null;
  }

  private safeError(error: unknown): string {
    const message = String(error);
    return this.token ? message.replaceAll(this.token, '[REDACTED]') : message;
  }

  get enabled(): boolean { return this.bot !== null; }

  onModuleInit(): void {
    if (!this.bot) return;
    this.bot.command('start', async (ctx) => {
      if (ctx.chat.type !== 'private') return;
      const keyboard = new Keyboard().requestContact('Telefon raqamni yuborish').resized();
      await ctx.reply('Eslatmalar uchun o‘z telefon raqamingizni yuboring.', { reply_markup: keyboard });
    });
    this.bot.on('message:contact', async (ctx) => {
      if (ctx.chat.type !== 'private') return;
      const result = await this.linkContact(ctx.from.id, ctx.message.contact.user_id,
        ctx.message.contact.phone_number, ctx.chat.id);
      const replies: Record<ContactLinkResult, string> = {
        LINKED: 'Ulandingiz. Qabul eslatmalari shu chatga yuboriladi.',
        WRONG_CONTACT: 'Faqat o‘zingizning kontaktingizni yuboring.',
        INVALID_PHONE: 'Telefon raqami noto‘g‘ri.',
        NOT_FOUND: 'Bu telefon raqamidagi bemor topilmadi.',
      };
      await ctx.reply(replies[result], { reply_markup: { remove_keyboard: true } });
    });
    this.bot.catch((error) => this.logger.error(`Telegram handler xatosi: ${this.safeError(error.error)}`));
    void this.bot.start().catch((error: unknown) => {
      this.logger.error(`Telegram polling xatosi: ${this.safeError(error)}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.bot?.isRunning()) await this.bot.stop();
  }

  async linkContact(fromId: number, contactUserId: number | undefined,
    phoneNumber: string, chatId: number): Promise<ContactLinkResult> {
    if (contactUserId !== fromId) return 'WRONG_CONTACT';
    const phone = normalizePhone(phoneNumber);
    if (!phone) return 'INVALID_PHONE';
    const result = await this.prisma.patient.updateMany({
      where: { phone }, data: { telegramChatId: String(chatId) },
    });
    return result.count > 0 ? 'LINKED' : 'NOT_FOUND';
  }

  async sendMessage(chatId: string, text: string): Promise<void> {
    if (!this.bot) throw new Error('Telegram bot sozlanmagan');
    try {
      await this.bot.api.sendMessage(chatId, text);
    } catch (error) {
      // Yuqori qatlam xatoni loglaydi; original xatoda bot tokenli URL bo'lishi mumkin.
      throw new Error(this.safeError(error));
    }
  }
}
