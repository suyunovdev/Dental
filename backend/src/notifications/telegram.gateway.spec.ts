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
});
