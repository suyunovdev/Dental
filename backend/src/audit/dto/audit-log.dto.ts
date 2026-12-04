import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';

export class AuditActorDto {
  @ApiProperty({ example: 1 })
  id!: number;

  @ApiProperty({ example: 'Aliyev Jasur' })
  fullName!: string;
}

export class AuditLogEntryDto {
  @ApiProperty({ example: 101 })
  id!: number;

  @ApiPropertyOptional({ type: AuditActorDto, nullable: true })
  actor!: AuditActorDto | null;

  @ApiProperty({ example: 'UPDATE' })
  action!: string;

  @ApiProperty({ example: 'Patient' })
  entity!: string;

  @ApiPropertyOptional({ example: 42, nullable: true })
  entityId!: number | null;

  @ApiPropertyOptional({ example: "Bemor ma'lumotlari yangilandi", nullable: true })
  summary!: string | null;

  @ApiPropertyOptional({ nullable: true })
  before!: unknown;

  @ApiPropertyOptional({ nullable: true })
  after!: unknown;

  @ApiPropertyOptional({ example: '127.0.0.1', nullable: true })
  ip!: string | null;

  @ApiProperty({ example: '2026-12-04T10:00:00.000Z' })
  createdAt!: string;
}

function toOptionalPositiveInt(value: unknown): unknown {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  return Number(value);
}

export class AuditLogQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 'Patient' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsOptional()
  @IsString()
  entity?: string;

  @ApiPropertyOptional({ example: 42 })
  @Transform(({ value }) => toOptionalPositiveInt(value))
  @IsOptional()
  @IsInt()
  @Min(1)
  entityId?: number;

  @ApiPropertyOptional({ example: 1 })
  @Transform(({ value }) => toOptionalPositiveInt(value))
  @IsOptional()
  @IsInt()
  @Min(1)
  actorId?: number;

  @ApiPropertyOptional({ example: '2026-12-01', description: 'Boshlanish sanasi (YYYY-MM-DD yoki ISO)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-04', description: 'Tugash sanasi (YYYY-MM-DD yoki ISO)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsOptional()
  @IsDateString()
  to?: string;
}
