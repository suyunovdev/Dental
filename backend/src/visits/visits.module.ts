import { Module } from '@nestjs/common';
import { AppointmentsModule } from '../appointments/appointments.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { PatientVisitsController, VisitsController } from './visits.controller.js';
import { VisitsService } from './visits.service.js';

@Module({
  imports: [AppointmentsModule, CatalogModule, AuthModule],
  controllers: [VisitsController, PatientVisitsController],
  providers: [VisitsService],
  exports: [VisitsService],
})
export class VisitsModule {}
