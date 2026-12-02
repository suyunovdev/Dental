import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { ChairsController } from './chairs.controller.js';
import { ChairsService } from './chairs.service.js';

@Module({
  imports: [AuditModule],
  controllers: [ChairsController],
  providers: [ChairsService],
})
export class ChairsModule {}
