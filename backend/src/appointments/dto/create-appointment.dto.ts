import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateAppointmentDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) patientId!: number;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) doctorId!: number;
  @ApiProperty({ format: 'date-time' }) @IsISO8601() startAt!: string;
  @ApiProperty({ format: 'date-time' }) @IsISO8601() endAt!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) chairId?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
