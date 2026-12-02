import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AppointmentStatus } from '../../generated/prisma/client.js';

export class AppointmentPatientDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ nullable: true }) birthDate!: string | null;
}

export class AppointmentDoctorDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty({ nullable: true }) specialty!: string | null;
  @ApiProperty({ nullable: true }) color!: string | null;
}

export class AppointmentChairDto {
  @ApiProperty() id!: number;
  @ApiProperty() name!: string;
  @ApiProperty() isActive!: boolean;
}

export class AppointmentDto {
  @ApiProperty() id!: number;
  @ApiProperty({ format: 'date-time' }) startAt!: string;
  @ApiProperty({ format: 'date-time' }) endAt!: string;
  @ApiProperty({ enum: AppointmentStatus }) status!: AppointmentStatus;
  @ApiProperty({ nullable: true }) note!: string | null;
  @ApiProperty({ nullable: true }) cancelReason!: string | null;
  @ApiProperty({ nullable: true, format: 'date-time' }) arrivedAt!: string | null;
  @ApiProperty({ type: AppointmentPatientDto }) patient!: AppointmentPatientDto;
  @ApiProperty({ type: AppointmentDoctorDto }) doctor!: AppointmentDoctorDto;
  @ApiPropertyOptional({ type: AppointmentChairDto, nullable: true }) chair!: AppointmentChairDto | null;
  @ApiProperty({ nullable: true }) visitId!: number | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}
