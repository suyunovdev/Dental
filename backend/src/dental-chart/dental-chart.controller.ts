import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '../generated/prisma/client.js';
import { CurrentUser, Roles } from '../common/decorators/index.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { DentalChartService } from './dental-chart.service.js';
import { CreateToothRecordDto, ToothRecordDto, ToothStateDto } from './dto/tooth.dto.js';

@ApiTags('dental-chart')
@ApiBearerAuth()
@Controller('patients/:id/teeth')
export class DentalChartController {
  constructor(private readonly chart: DentalChartService) {}

  @Get()
  @Roles(Role.ADMIN, Role.DOCTOR)
  @ApiOkResponse({ type: ToothStateDto, isArray: true })
  current(@Param('id', ParseIntPipe) patientId: number,
    @CurrentUser() user: CurrentUserPayload): Promise<ToothStateDto[]> {
    return this.chart.current(patientId, user);
  }

  @Get(':toothNumber/history')
  @Roles(Role.ADMIN, Role.DOCTOR)
  @ApiOkResponse({ type: ToothRecordDto, isArray: true })
  history(@Param('id', ParseIntPipe) patientId: number,
    @Param('toothNumber', ParseIntPipe) toothNumber: number,
    @CurrentUser() user: CurrentUserPayload): Promise<ToothRecordDto[]> {
    return this.chart.history(patientId, toothNumber, user);
  }

  @Post()
  @Roles(Role.DOCTOR)
  @ApiCreatedResponse({ type: ToothRecordDto })
  create(@Param('id', ParseIntPipe) patientId: number,
    @Body() dto: CreateToothRecordDto,
    @CurrentUser() user: CurrentUserPayload): Promise<ToothRecordDto> {
    return this.chart.create(patientId, dto, user);
  }
}
