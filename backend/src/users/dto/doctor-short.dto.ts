import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** api.md 3: DoctorShort */
export class DoctorShortDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiPropertyOptional({ type: String, nullable: true }) specialty!: string | null;
  @ApiPropertyOptional({ type: String, nullable: true }) color!: string | null;
}
