import { Module } from '@nestjs/common';
import { ScheduleModule as CronModule } from '@nestjs/schedule';
import { AppConfigModule } from './config/app-config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AuditModule } from './audit/audit.module.js';
import { DentalChartModule } from './dental-chart/dental-chart.module.js';
import { VisitsModule } from './visits/visits.module.js';
import { TreatmentPlansModule } from './treatment-plans/treatment-plans.module.js';
import { FilesModule } from './files/files.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { UsersModule } from './users/users.module.js';
import { ScheduleModule } from './schedule/schedule.module.js';
import { ChairsModule } from './chairs/chairs.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { PatientsModule } from './patients/patients.module.js';
import { AppointmentsModule } from './appointments/appointments.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';

@Module({
  imports: [
    CronModule.forRoot(),
    AppConfigModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    AuditModule,
    DentalChartModule,
    VisitsModule,
    TreatmentPlansModule,
    FilesModule,
    PaymentsModule,
    ReportsModule,
    UsersModule,
    ScheduleModule,
    ChairsModule,
    CatalogModule,
    PatientsModule,
    AppointmentsModule,
    NotificationsModule,
  ],
})
export class AppModule {}
