import { Body, Controller, Get, Param, ParseArrayPipe, ParseIntPipe, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Roles } from '../common/decorators/index.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { Role } from '../generated/prisma/client.js';
import { ScheduleDayDto } from './dto/schedule-day.dto.js';
import { ScheduleService } from './schedule.service.js';

/** api.md 4.3 — shifokor ish jadvali */
@ApiTags('Ish jadvali va kreslolar')
@ApiBearerAuth()
@Controller('doctors')
export class ScheduleController {
  constructor(private readonly schedule: ScheduleService) {}

  @Get(':id/schedule')
  @ApiOperation({ summary: "Shifokor ish jadvali (doim 7 kun). Hamma ko'radi" })
  @ApiOkResponse({ type: ScheduleDayDto, isArray: true })
  get(@Param('id', ParseIntPipe) id: number) {
    return this.schedule.getSchedule(id);
  }

  @Put(':id/schedule')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Butun haftani almashtirish (7 ta kun)' })
  @ApiBody({ type: ScheduleDayDto, isArray: true })
  @ApiOkResponse({ type: ScheduleDayDto, isArray: true })
  put(
    @Param('id', ParseIntPipe) id: number,
    @Body(new ParseArrayPipe({ items: ScheduleDayDto, whitelist: true, forbidNonWhitelisted: true }))
    days: ScheduleDayDto[],
    @CurrentUser() actor: CurrentUserPayload,
    @Req() req: Request,
  ) {
    return this.schedule.setSchedule(id, days, actor.id, req.ip);
  }
}
