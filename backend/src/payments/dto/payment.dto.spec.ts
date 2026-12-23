import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { DiscountDto, RefundDto } from './payment.dto.js';

// Issue #75 (TC-PAY-014): reason faqat bo'sh joydan iborat bo'lmasin.
// ValidationPipe `transform: true` bilan ishlaydi — @Transform avval trim qiladi,
// keyin @MinLength(3) tekshiradi.

async function check(cls: typeof DiscountDto | typeof RefundDto, reason: string) {
  const dto = plainToInstance(cls, { amount: 1000, reason });
  return validate(dto);
}

describe('Chegirma/qaytarish sababi (issue #75)', () => {
  it('bo‘sh joydan iborat sabab rad etiladi', async () => {
    const discountErrors = await check(DiscountDto, '   ');
    const refundErrors = await check(RefundDto, '   ');
    expect(discountErrors.length).toBeGreaterThan(0);
    expect(refundErrors.length).toBeGreaterThan(0);
    expect(Object.keys(discountErrors[0].constraints ?? {})).toContain('minLength');
  });

  it('sababning chetidagi bo‘sh joylar olib tashlanadi', async () => {
    const dto = plainToInstance(DiscountDto, { amount: 1000, reason: '  Kech   ' });
    expect(dto.reason).toBe('Kech');
    expect(await validate(dto)).toHaveLength(0);
  });
});
