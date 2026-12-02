import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../common/decorators/index.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { Role } from '../generated/prisma/client.js';
import { AddVisitServiceDto, StartVisitDto, UpdateVisitDto, VisitDto } from './dto/visit.dto.js';
import { VisitsService } from './visits.service.js';

/** api.md 4.7 — tashriflar. Yuritish faqat o'sha qabul shifokori */
@ApiTags('Tashriflar')
@ApiBearerAuth()
@Controller('visits')
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Post()
  @Roles(Role.DOCTOR)
  @ApiCreatedResponse({ type: VisitDto })
  start(@Body() dto: StartVisitDto, @CurrentUser() user: CurrentUserPayload) {
    return this.visits.start(dto.appointmentId, user);
  }

  @Get(':id')
  @Roles(Role.DOCTOR, Role.ADMIN)
  @ApiOkResponse({ type: VisitDto })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: CurrentUserPayload) {
    return this.visits.findOne(id, user);
  }

  @Patch(':id')
  @Roles(Role.DOCTOR)
  @ApiOkResponse({ type: VisitDto })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateVisitDto, @CurrentUser() user: CurrentUserPayload) {
    return this.visits.update(id, dto, user);
  }

  @Post(':id/services')
  @Roles(Role.DOCTOR)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: VisitDto })
  addService(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddVisitServiceDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.visits.addService(id, dto, user);
  }

  @Delete(':id/services/:lineId')
  @Roles(Role.DOCTOR)
  @ApiOkResponse({ type: VisitDto })
  removeService(
    @Param('id', ParseIntPipe) id: number,
    @Param('lineId', ParseIntPipe) lineId: number,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.visits.removeService(id, lineId, user);
  }

  @Post(':id/complete')
  @Roles(Role.DOCTOR)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: VisitDto })
  complete(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: CurrentUserPayload) {
    return this.visits.complete(id, user);
  }
}

@ApiTags('Tashriflar')
@ApiBearerAuth()
@Controller('patients/:id/visits')
export class PatientVisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Get()
  @Roles(Role.DOCTOR, Role.ADMIN)
  @ApiOkResponse({ type: VisitDto, isArray: true })
  findAll(@Param('id', ParseIntPipe) patientId: number, @CurrentUser() user: CurrentUserPayload) {
    return this.visits.forPatient(patientId, user);
  }
}
