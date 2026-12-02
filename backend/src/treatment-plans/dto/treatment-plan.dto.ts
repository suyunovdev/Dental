import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const PLAN_STATUSES = ['ACTIVE', 'COMPLETED', 'CANCELLED'] as const;
export const PLAN_ITEM_STATUSES = ['PLANNED', 'DONE', 'CANCELLED'] as const;
export type PlanStatusValue = (typeof PLAN_STATUSES)[number];
export type PlanItemStatusValue = (typeof PLAN_ITEM_STATUSES)[number];

export class PlanDoctorDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty({ type: String, nullable: true }) specialty!: string | null;
  @ApiProperty({ type: String, nullable: true }) color!: string | null;
}

/** api.md 3: PlanItem */
export class PlanItemDto {
  @ApiProperty() id!: number;
  @ApiProperty() serviceId!: number;
  @ApiProperty() serviceName!: string;
  @ApiProperty({ type: Number, nullable: true }) toothNumber!: number | null;
  @ApiProperty() stage!: number;
  @ApiProperty() quantity!: number;
  @ApiProperty() unitPrice!: number;
  @ApiProperty() amount!: number;
  @ApiProperty({ enum: PLAN_ITEM_STATUSES }) status!: PlanItemStatusValue;
  @ApiProperty({ type: Number, nullable: true }) visitId!: number | null;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
}

/** api.md 3: TreatmentPlan. total — CANCELLED bo'lmagan bandlar yig'indisi */
export class TreatmentPlanDto {
  @ApiProperty() id!: number;
  @ApiProperty() patientId!: number;
  @ApiProperty({ type: PlanDoctorDto }) doctor!: PlanDoctorDto;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: PLAN_STATUSES }) status!: PlanStatusValue;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty({ type: [PlanItemDto] }) items!: PlanItemDto[];
  @ApiProperty() total!: number;
  @ApiProperty() createdAt!: string;
}

export class CreatePlanItemDto {
  @ApiProperty() @IsInt() serviceId!: number;
  @ApiPropertyOptional({ description: 'FDI raqami' })
  @IsOptional()
  @IsInt()
  toothNumber?: number;
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  stage?: number;
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 32 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(32)
  quantity?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CreatePlanDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
  @ApiProperty({ type: [CreatePlanItemDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreatePlanItemDto)
  items!: CreatePlanItemDto[];
}

export class UpdatePlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
  @ApiPropertyOptional({ enum: PLAN_STATUSES })
  @IsOptional()
  @IsIn(PLAN_STATUSES)
  status?: PlanStatusValue;
}

export class UpdatePlanItemDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  stage?: number;
  @ApiPropertyOptional({ minimum: 1, maximum: 32 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(32)
  quantity?: number;
  @ApiPropertyOptional({ description: 'FDI raqami' })
  @IsOptional()
  @IsInt()
  toothNumber?: number;
  @ApiPropertyOptional({ enum: PLAN_ITEM_STATUSES })
  @IsOptional()
  @IsIn(PLAN_ITEM_STATUSES)
  status?: PlanItemStatusValue;
  @ApiPropertyOptional({
    description: 'DONE qilinganda — shu bemorning tashrifi',
  })
  @IsOptional()
  @IsInt()
  visitId?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
