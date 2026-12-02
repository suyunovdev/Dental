import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import {
  PatientPlansController,
  TreatmentPlansController,
} from './treatment-plans.controller.js';
import { TreatmentPlansService } from './treatment-plans.service.js';

@Module({
  imports: [AuditModule, AuthModule, CatalogModule],
  controllers: [PatientPlansController, TreatmentPlansController],
  providers: [TreatmentPlansService],
})
export class TreatmentPlansModule {}
