import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { FDI_TOOTH_NUMBERS, assertFdiToothNumber } from './fdi.js';

describe('FDI tish raqamlari', () => {
  it('32 doimiy va 20 sut tishini qabul qiladi', () => {
    expect(FDI_TOOTH_NUMBERS).toHaveLength(52);
    expect(new Set(FDI_TOOTH_NUMBERS).size).toBe(52);
    for (const number of FDI_TOOTH_NUMBERS) expect(() => assertFdiToothNumber(number)).not.toThrow();
  });

  it.each([0, 19, 20, 49, 50, 60, 69, 86, -1, 11.5])('%i rad etiladi', (number) => {
    expect(() => assertFdiToothNumber(number)).toThrow(BadRequestException);
  });
});
