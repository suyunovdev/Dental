import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MSG = "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak";

export class SummaryQueryDto {
  @ApiPropertyOptional({
    example: '2026-12-02',
    description: 'Toshkent kuni (standart — bugun)',
  })
  @IsOptional()
  @Matches(DAY, { message: DAY_MSG })
  date?: string;
}

export class RangeQueryDto {
  @ApiProperty({ example: '2026-12-01' })
  @Matches(DAY, { message: DAY_MSG })
  from!: string;
  @ApiProperty({ example: '2026-12-31' })
  @Matches(DAY, { message: DAY_MSG })
  to!: string;
  @ApiPropertyOptional({
    enum: ['xlsx'],
    description: "xlsx — JSON o'rniga Excel fayl",
  })
  @IsOptional()
  @IsIn(['xlsx'])
  format?: 'xlsx';
}

export class DebtorsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ default: 1, description: "Kamida shu qarz (so'm)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  minDebt?: number;
  @ApiPropertyOptional({ enum: ['xlsx'] })
  @IsOptional()
  @IsIn(['xlsx'])
  format?: 'xlsx';
}

export class RevenueDto {
  @ApiProperty() cash!: number;
  @ApiProperty() card!: number;
  @ApiProperty() transfer!: number;
  @ApiProperty() refunds!: number;
  @ApiProperty() net!: number;
}

export class AppointmentCountsDto {
  @ApiProperty() total!: number;
  @ApiProperty() SCHEDULED!: number;
  @ApiProperty() ARRIVED!: number;
  @ApiProperty() IN_PROGRESS!: number;
  @ApiProperty() COMPLETED!: number;
  @ApiProperty() CANCELLED!: number;
  @ApiProperty() NO_SHOW!: number;
}

export class SummaryDto {
  @ApiProperty() date!: string;
  @ApiProperty({ type: RevenueDto }) revenue!: RevenueDto;
  @ApiProperty() visitsCompleted!: number;
  @ApiProperty({ type: AppointmentCountsDto })
  appointments!: AppointmentCountsDto;
  @ApiProperty() newPatients!: number;
  @ApiProperty({ description: 'Hamma bemorlarning umumiy qarzi (hozirgi)' })
  totalDebt!: number;
}

export class DailyRevenueRowDto extends RevenueDto {
  @ApiProperty() date!: string;
  @ApiProperty() paymentsCount!: number;
}

export class ReportDoctorDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty({ type: String, nullable: true }) specialty!: string | null;
  @ApiProperty({ type: String, nullable: true }) color!: string | null;
}

export class DoctorReportRowDto {
  @ApiProperty({ type: ReportDoctorDto }) doctor!: ReportDoctorDto;
  @ApiProperty() visitsCount!: number;
  @ApiProperty() billed!: number;
  @ApiProperty() billedShare!: number;
  @ApiProperty() collected!: number;
  @ApiProperty() collectedShare!: number;
}

export class DebtorPatientDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ type: String, nullable: true }) birthDate!: string | null;
}

export class DebtorRowDto {
  @ApiProperty({ type: DebtorPatientDto }) patient!: DebtorPatientDto;
  @ApiProperty() debt!: number;
  @ApiProperty() unpaidVisits!: number;
  @ApiProperty() oldestUnpaidAt!: string;
  @ApiProperty() lastVisitAt!: string;
}
