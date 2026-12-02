import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DentalChartController } from './dental-chart.controller.js';
import { DentalChartService } from './dental-chart.service.js';

@Module({
  imports: [AuthModule],
  controllers: [DentalChartController],
  providers: [DentalChartService],
  exports: [DentalChartService],
})
export class DentalChartModule {}
