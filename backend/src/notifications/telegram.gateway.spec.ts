import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service.js';
import { TelegramGateway } from './telegram.gateway.js';

describe('TelegramGateway kontaktni ulash', () => {
  const updateMany = vi.fn().mockResolvedValue({ count: 2 });
  const gateway = new TelegramGateway(
    { patient: { updateMany } } as unknown as PrismaService,
    { get: () => undefined } as unknown as ConfigService,
  );

  it('token bo‘lmasa bot ishga tushmaydi', () => {
    expect(gateway.enabled).toBe(false);
    expect(gateway.onModuleInit()).toBeUndefined();
  });

  it('boshqa odam kontakti rad etiladi', async () => {
    updateMany.mockClear();
    expect(await gateway.linkContact(7, 8, '901234567', 123)).toBe('WRONG_CONTACT');
    expect(await gateway.linkContact(7, undefined, '901234567', 123)).toBe('WRONG_CONTACT');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('telefon normallanadi va bir raqamdagi hamma bemor ulanadi', async () => {
    updateMany.mockClear();
    expect(await gateway.linkContact(7, 7, '90 123 45 67', 123)).toBe('LINKED');
    expect(updateMany).toHaveBeenCalledWith({
      where: { phone: '+998901234567' }, data: { telegramChatId: '123' },
    });
  });

  it('noto‘g‘ri yoki topilmagan raqam rad etiladi', async () => {
    expect(await gateway.linkContact(7, 7, 'abc', 123)).toBe('INVALID_PHONE');
    updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await gateway.linkContact(7, 7, '+998901234567', 123)).toBe('NOT_FOUND');
  });

  it('Telegram yuborish xatosi tokenni yuqori qatlamga chiqarmaydi', async () => {
    const token = 'test-token-123';
    const withToken = new TelegramGateway(
      { patient: { updateMany } } as unknown as PrismaService,
      { get: () => token } as unknown as ConfigService,
    );
    const bot = (withToken as unknown as { bot: { api: { sendMessage: (chat: string, text: string) => Promise<unknown> } } }).bot;
    vi.spyOn(bot.api, 'sendMessage').mockRejectedValueOnce(
      new Error(`request to https://api.telegram.org/bot${token}/sendMessage failed`),
    );
    const error = await withToken.sendMessage('123', 'test').catch((cause: unknown) => cause);
    expect(String(error)).toContain('[REDACTED]');
    expect(String(error)).not.toContain(token);
  });
});
