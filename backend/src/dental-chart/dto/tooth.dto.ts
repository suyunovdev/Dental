import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ToothStatus } from '../../generated/prisma/client.js';

export class CreateToothRecordDto {
  @ApiProperty() @Type(() => Number) @IsInt() toothNumber!: number;
  @ApiProperty({ enum: ToothStatus }) @IsEnum(ToothStatus) status!: ToothStatus;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) visitId!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class ToothDoctorDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty({ nullable: true }) specialty!: string | null;
  @ApiProperty({ nullable: true }) color!: string | null;
}

export class ToothStateDto {
  @ApiProperty() toothNumber!: number;
  @ApiProperty({ enum: ToothStatus }) status!: ToothStatus;
  @ApiProperty({ nullable: true }) note!: string | null;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ type: ToothDoctorDto }) doctor!: ToothDoctorDto;
}

export class ToothRecordDto {
  @ApiProperty() id!: number;
  @ApiProperty() toothNumber!: number;
  @ApiProperty({ enum: ToothStatus }) status!: ToothStatus;
  @ApiProperty({ nullable: true }) note!: string | null;
  @ApiProperty({ nullable: true }) visitId!: number | null;
  @ApiProperty({ type: ToothDoctorDto }) doctor!: ToothDoctorDto;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
