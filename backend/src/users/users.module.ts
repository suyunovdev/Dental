import { Module } from '@nestjs/common';
import { DoctorsController, UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [UsersController, DoctorsController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
