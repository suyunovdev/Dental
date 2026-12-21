import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';

export const PAYMENT_METHODS = ['CASH', 'CARD', 'TRANSFER'] as const;
export type PaymentMethodValue = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_TYPES = ['PAYMENT', 'REFUND'] as const;
export type PaymentTypeValue = (typeof PAYMENT_TYPES)[number];

/** Pul summalari — butun so'm, 1 mlrd dan oshmaydi */
const MAX_AMOUNT = 1_000_000_000;

export class BillPatientDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty() phone!: string;
  @ApiProperty({ type: String, nullable: true }) birthDate!: string | null;
}

export class BillDoctorDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
  @ApiProperty({ type: String, nullable: true }) specialty!: string | null;
  @ApiProperty({ type: String, nullable: true }) color!: string | null;
}

export class PaymentCashierDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
}

/** api.md 3: Payment (+ refundedAmount — shu to'lovdan qaytarilgan jami) */
export class PaymentDto {
  @ApiProperty() id!: number;
  @ApiProperty() visitId!: number;
  @ApiProperty({ type: BillPatientDto }) patient!: BillPatientDto;
  @ApiProperty({ enum: PAYMENT_TYPES }) type!: PaymentTypeValue;
  @ApiProperty({ enum: PAYMENT_METHODS }) method!: PaymentMethodValue;
  @ApiProperty() amount!: number;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty({ type: Number, nullable: true }) refundOfId!: number | null;
  @ApiProperty({
    description:
      "PAYMENT uchun: shu to'lovdan qaytarilgan jami (REFUND uchun 0)",
  })
  refundedAmount!: number;
  @ApiProperty({ type: PaymentCashierDto }) cashier!: PaymentCashierDto;
  @ApiProperty() createdAt!: string;
}

/** api.md 3: VisitBalance */
export class VisitBalanceDto {
  @ApiProperty() visitId!: number;
  @ApiProperty() completedAt!: string;
  @ApiProperty({ type: BillDoctorDto }) doctor!: BillDoctorDto;
  @ApiProperty() total!: number;
  @ApiProperty() paid!: number;
  @ApiProperty() debt!: number;
}

/** api.md 3: UnpaidVisit */
export class UnpaidVisitDto extends VisitBalanceDto {
  @ApiProperty({ type: BillPatientDto }) patient!: BillPatientDto;
}

/** api.md 3: PatientBalance */
export class PatientBalanceDto {
  @ApiProperty() patientId!: number;
  @ApiProperty() totalBilled!: number;
  @ApiProperty() totalPaid!: number;
  @ApiProperty() debt!: number;
  @ApiProperty({ type: [VisitBalanceDto] }) visits!: VisitBalanceDto[];
}

export class BillLineDto {
  @ApiProperty() id!: number;
  @ApiProperty() serviceName!: string;
  @ApiProperty({ type: Number, nullable: true }) toothNumber!: number | null;
  @ApiProperty() quantity!: number;
  @ApiProperty() unitPrice!: number;
  @ApiProperty() amount!: number;
}

/** Kassir uchun tashrif hisobi — tibbiy ma'lumotsiz (tashxis, shikoyat yo'q) */
export class VisitBillDto {
  @ApiProperty() visitId!: number;
  @ApiProperty({ enum: ['OPEN', 'COMPLETED'] }) status!: 'OPEN' | 'COMPLETED';
  @ApiProperty({ type: String, nullable: true }) completedAt!: string | null;
  @ApiProperty({ type: BillPatientDto }) patient!: BillPatientDto;
  @ApiProperty({ type: BillDoctorDto }) doctor!: BillDoctorDto;
  @ApiProperty({ type: [BillLineDto] }) lines!: BillLineDto[];
  @ApiProperty() subtotal!: number;
  @ApiProperty() discountAmount!: number;
  @ApiProperty({ type: String, nullable: true }) discountReason!: string | null;
  @ApiProperty() total!: number;
  @ApiProperty() paid!: number;
  @ApiProperty() debt!: number;
  @ApiProperty({
    description: "Chegirma mumkinmi (tashrifga hali to'lov yo'q)",
  })
  canDiscount!: boolean;
  @ApiProperty({ description: "Kassir uchun chegirma chegarasi (so'm)" })
  cashierMaxDiscount!: number;
  @ApiProperty({ type: [PaymentDto] }) payments!: PaymentDto[];
}

export class ReceiptLineDto {
  @ApiProperty() name!: string;
  @ApiProperty({ type: Number, nullable: true }) toothNumber!: number | null;
  @ApiProperty() quantity!: number;
  @ApiProperty() unitPrice!: number;
  @ApiProperty() amount!: number;
}

/** api.md 3: Receipt */
export class ReceiptDto {
  @ApiProperty({ example: '000123' }) receiptNo!: string;
  @ApiProperty() clinicName!: string;
  @ApiProperty() clinicPhone!: string;
  @ApiProperty() createdAt!: string;
  @ApiProperty() cashier!: string;
  @ApiProperty() patient!: string;
  @ApiProperty() doctor!: string;
  @ApiProperty({ type: [ReceiptLineDto] }) lines!: ReceiptLineDto[];
  @ApiProperty() subtotal!: number;
  @ApiProperty() discountAmount!: number;
  @ApiProperty() total!: number;
  @ApiProperty({ description: 'Shu chekdagi summa (qaytarishda manfiy)' })
  paidNow!: number;
  @ApiProperty({ enum: PAYMENT_METHODS }) method!: PaymentMethodValue;
  @ApiProperty({ description: "Shu chekkacha jami to'langan (sof)" })
  paidTotal!: number;
  @ApiProperty() debtLeft!: number;
  @ApiProperty({ enum: PAYMENT_TYPES }) type!: PaymentTypeValue;
}

export class PaymentTotalsDto {
  @ApiProperty() cash!: number;
  @ApiProperty() card!: number;
  @ApiProperty() transfer!: number;
  @ApiProperty() refunds!: number;
  @ApiProperty() net!: number;
}

export class PaymentListDto {
  @ApiProperty({ type: [PaymentDto] }) items!: PaymentDto[];
  @ApiProperty() total!: number;
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty({ type: PaymentTotalsDto }) totals!: PaymentTotalsDto;
}

export class CreatePaymentDto {
  @ApiProperty() @IsInt() visitId!: number;
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT)
  amount!: number;
  @ApiProperty({ enum: PAYMENT_METHODS })
  @IsIn(PAYMENT_METHODS)
  method!: PaymentMethodValue;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class RefundDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT)
  amount!: number;
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class DiscountDto {
  @ApiProperty({ minimum: 0, description: '0 — chegirmani olib tashlash' })
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT)
  amount!: number;
  @ApiProperty()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class UnpaidQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Bemor F.I.Sh. yoki telefoni' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class PaymentListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'ISO vaqt (shu paytdan)' })
  @IsOptional()
  @IsDateString()
  from?: string;
  @ApiPropertyOptional({ description: 'ISO vaqt (shu paytgacha, kirmaydi)' })
  @IsOptional()
  @IsDateString()
  to?: string;
  @ApiPropertyOptional({ enum: PAYMENT_METHODS })
  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  method?: PaymentMethodValue;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  cashierId?: number;
}
