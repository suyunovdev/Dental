import { Module } from '@nestjs/common';
import { AppConfigModule } from './config/app-config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { DentalChartModule } from './dental-chart/dental-chart.module.js';
import { VisitsModule } from './visits/visits.module.js';
import { UsersModule } from './users/users.module.js';
import { ScheduleModule } from './schedule/schedule.module.js';
import { ChairsModule } from './chairs/chairs.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { PatientsModule } from './patients/patients.module.js';
import { AppointmentsModule } from './appointments/appointments.module.js';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    HealthModule,
    AuthModule,
    DentalChartModule,
    VisitsModule,
    UsersModule,
    ScheduleModule,
    ChairsModule,
    CatalogModule,
    PatientsModule,
    AppointmentsModule,
  ],
})
export class AppModule {}
