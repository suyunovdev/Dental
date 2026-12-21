import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { DiscountDto } from './payment.dto.js';

describe('DiscountDto', () => {
  it('rejects a reason made only of whitespace', async () => {
    const dto = plainToInstance(DiscountDto, { amount: 50_000, reason: '   ' });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'reason')).toBe(true);
  });

  it('trims a valid reason before it is saved', async () => {
    const dto = plainToInstance(DiscountDto, {
      amount: 50_000,
      reason: '  Doimiy mijoz  ',
    });

    expect(await validate(dto)).toEqual([]);
    expect(dto.reason).toBe('Doimiy mijoz');
  });
});
