import { ApiProperty } from '@nestjs/swagger';

export class PatientDuplicateDto {
  @ApiProperty({ example: 42, description: 'Avval mavjud bo\'lgan bemor ID si' })
  existingId!: number;
}
