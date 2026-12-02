import {
  Body,
  Controller,
  Get,
  Headers,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser, Roles } from '../common/decorators/index.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { ApiPaginatedResponse } from '../common/dto/pagination.dto.js';
import { Role } from '../generated/prisma/client.js';
import {
  CreatePaymentDto,
  DiscountDto,
  PatientBalanceDto,
  PaymentDto,
  PaymentListDto,
  PaymentListQueryDto,
  ReceiptDto,
  RefundDto,
  UnpaidQueryDto,
  UnpaidVisitDto,
  VisitBillDto,
} from './dto/payment.dto.js';
import { PaymentsService } from './payments.service.js';

/** api.md 4.11 — to'lovlar. To'lov yozuvlari o'chirilmaydi va tahrirlanmaydi */
@ApiTags("To'lovlar")
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('unpaid-visits')
  @Roles(Role.CASHIER, Role.ADMIN)
  @ApiPaginatedResponse(UnpaidVisitDto)
  unpaid(@Query() q: UnpaidQueryDto) {
    return this.payments.unpaidVisits(q);
  }

  @Post()
  @Roles(Role.CASHIER, Role.ADMIN)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    description: "To'lov oynasi uchun UUID; qayta urinishda xuddi shu kalit",
  })
  @ApiCreatedResponse({
    type: PaymentDto,
    description: "Yangi to'lov (takror kalit — 200 va avvalgi to'lov)",
  })
  async pay(
    @Body() dto: CreatePaymentDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: CurrentUserPayload,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PaymentDto> {
    const { payment, created } = await this.payments.pay(
      dto,
      key,
      user,
      req.ip,
    );
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return payment;
  }

  @Post(':id/refund')
  @Roles(Role.ADMIN)
  @ApiCreatedResponse({ type: PaymentDto })
  refund(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RefundDto,
    @CurrentUser() user: CurrentUserPayload,
    @Req() req: Request,
  ) {
    return this.payments.refund(id, dto, user, req.ip);
  }

  @Get()
  @Roles(Role.CASHIER, Role.ADMIN)
  @ApiOkResponse({ type: PaymentListDto })
  list(@Query() q: PaymentListQueryDto) {
    return this.payments.list(q);
  }

  @Get(':id/receipt')
  @Roles(Role.CASHIER, Role.ADMIN)
  @ApiOkResponse({ type: ReceiptDto })
  receipt(@Param('id', ParseIntPipe) id: number) {
    return this.payments.receipt(id);
  }
}

/** Tashrif hisobi va chegirma (kassa uchun, tibbiy ma'lumotsiz) */
@ApiTags("To'lovlar")
@ApiBearerAuth()
@Controller('visits')
export class VisitBillingController {
  constructor(private readonly payments: PaymentsService) {}

  @Get(':id/bill')
  @Roles(Role.CASHIER, Role.ADMIN)
  @ApiOkResponse({ type: VisitBillDto })
  bill(@Param('id', ParseIntPipe) id: number) {
    return this.payments.bill(id);
  }

  @Post(':id/discount')
  @Roles(Role.CASHIER, Role.ADMIN)
  @ApiCreatedResponse({ type: VisitBillDto })
  discount(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DiscountDto,
    @CurrentUser() user: CurrentUserPayload,
    @Req() req: Request,
  ) {
    return this.payments.discount(id, dto, user, req.ip);
  }
}

@ApiTags("To'lovlar")
@ApiBearerAuth()
@Controller('patients/:id/balance')
export class PatientBalanceController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  @Roles(Role.CASHIER, Role.ADMIN, Role.RECEPTIONIST)
  @ApiOkResponse({ type: PatientBalanceDto })
  balance(@Param('id', ParseIntPipe) id: number) {
    return this.payments.getPatientBalance(id);
  }
}
