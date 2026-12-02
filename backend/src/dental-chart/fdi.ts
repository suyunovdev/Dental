import { BadRequestException } from '@nestjs/common';

export const FDI_TOOTH_NUMBERS = [
  ...[1, 2, 3, 4].flatMap((quadrant) => Array.from({ length: 8 }, (_, index) => quadrant * 10 + index + 1)),
  ...[5, 6, 7, 8].flatMap((quadrant) => Array.from({ length: 5 }, (_, index) => quadrant * 10 + index + 1)),
] as const;

export function assertFdiToothNumber(value: number): void {
  if (!FDI_TOOTH_NUMBERS.includes(value)) {
    throw new BadRequestException({ statusCode: 400, code: 'VALIDATION_ERROR', message: 'FDI tish raqami noto‘g‘ri' });
  }
}
