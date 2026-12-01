import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AppointmentsController, PatientAppointmentsController } from './appointments.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [AppointmentsController, PatientAppointmentsController],
})
export class AppointmentsModule {}
