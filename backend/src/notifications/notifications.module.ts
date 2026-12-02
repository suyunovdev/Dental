import { Module } from '@nestjs/common';
import { TelegramGateway } from './telegram.gateway.js';
import { RemindersService } from './reminders.service.js';

@Module({ providers: [TelegramGateway, RemindersService] })
export class NotificationsModule {}
