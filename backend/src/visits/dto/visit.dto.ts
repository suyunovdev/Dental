import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class VisitPatientDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ type: String, nullable: true }) birthDate!: string | null;
  @ApiProperty({ type: String, nullable: true }) allergies!: string | null;
}

export class VisitDoctorDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty({ type: String, nullable: true }) specialty!: string | null;
  @ApiProperty({ type: String, nullable: true }) color!: string | null;
}

export class VisitServiceLineDto {
  @ApiProperty() id!: number;
  @ApiProperty() serviceId!: number;
  @ApiProperty() serviceName!: string;
  @ApiProperty({ type: Number, nullable: true }) toothNumber!: number | null;
  @ApiProperty() quantity!: number;
  @ApiProperty() unitPrice!: number;
  @ApiProperty() amount!: number;
}

/** api.md 3: Visit */
export class VisitDto {
  @ApiProperty() id!: number;
  @ApiProperty() appointmentId!: number;
  @ApiProperty({ enum: ['OPEN', 'COMPLETED'] }) status!: 'OPEN' | 'COMPLETED';
  @ApiProperty({ type: VisitPatientDto }) patient!: VisitPatientDto;
  @ApiProperty({ type: VisitDoctorDto }) doctor!: VisitDoctorDto;
  @ApiProperty({ type: String, nullable: true }) complaint!: string | null;
  @ApiProperty({ type: String, nullable: true }) diagnosis!: string | null;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty() startedAt!: string;
  @ApiProperty({ type: String, nullable: true }) completedAt!: string | null;
  @ApiProperty({ type: [VisitServiceLineDto] }) services!: VisitServiceLineDto[];
  @ApiProperty() subtotal!: number;
  @ApiProperty() discountAmount!: number;
  @ApiProperty({ type: String, nullable: true }) discountReason!: string | null;
  @ApiProperty() total!: number;
}

export class StartVisitDto {
  @ApiProperty() @IsInt() appointmentId!: number;
}

export class UpdateVisitDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) complaint?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) diagnosis?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class AddVisitServiceDto {
  @ApiProperty() @IsInt() serviceId!: number;
  @ApiPropertyOptional({ description: 'FDI raqami' }) @IsOptional() @IsInt() toothNumber?: number;
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 32 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(32)
  quantity?: number;
}
