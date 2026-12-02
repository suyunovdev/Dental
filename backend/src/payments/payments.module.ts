import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import {
  PatientBalanceController,
  PaymentsController,
  VisitBillingController,
} from './payments.controller.js';
import { PaymentsService } from './payments.service.js';

@Module({
  imports: [AuditModule],
  controllers: [
    PaymentsController,
    VisitBillingController,
    PatientBalanceController,
  ],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
