import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsISO8601, IsOptional, Min } from 'class-validator';
import { AppointmentStatus } from '../../generated/prisma/client.js';

export class AppointmentQueryDto {
  @ApiProperty({ format: 'date-time' }) @IsISO8601() from!: string;
  @ApiProperty({ format: 'date-time' }) @IsISO8601() to!: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) doctorId?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) chairId?: number;
  @ApiPropertyOptional({ enum: AppointmentStatus }) @IsOptional() @IsEnum(AppointmentStatus) status?: AppointmentStatus;
}
