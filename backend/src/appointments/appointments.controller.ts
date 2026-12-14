import { Body, Controller, ForbiddenException, Get, HttpCode, HttpStatus, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '../generated/prisma/client.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { AppointmentsService } from './appointments.service.js';
import { AppointmentDto } from './dto/appointment.dto.js';
import { AppointmentQueryDto } from './dto/appointment-query.dto.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { UpdateAppointmentDto } from './dto/update-appointment.dto.js';
import { ChangeAppointmentStatusDto } from './dto/change-appointment-status.dto.js';

function requireRole(user: CurrentUserPayload, ...roles: Role[]): void {
  if (!roles.some((role) => user.roles.includes(role))) {
    throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Ruxsat yo‘q' });
  }
}

@ApiTags('appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  @ApiOkResponse({ type: AppointmentDto, isArray: true })
  findAll(@Query() query: AppointmentQueryDto, @CurrentUser() user: CurrentUserPayload): Promise<AppointmentDto[]> {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST, Role.DOCTOR);
    return this.appointments.findAll(query, user);
  }

  @Post()
  @ApiCreatedResponse({ type: AppointmentDto })
  create(@Body() dto: CreateAppointmentDto, @CurrentUser() user: CurrentUserPayload): Promise<AppointmentDto> {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST);
    return this.appointments.create(dto, user);
  }

  @Get(':id')
  @ApiOkResponse({ type: AppointmentDto })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: CurrentUserPayload): Promise<AppointmentDto> {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST, Role.DOCTOR);
    return this.appointments.findOne(id, user);
  }

  @Patch(':id')
  @ApiOkResponse({ type: AppointmentDto })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAppointmentDto,
    @CurrentUser() user: CurrentUserPayload): Promise<AppointmentDto> {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST);
    return this.appointments.update(id, dto, user);
  }

  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AppointmentDto })
  changeStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: ChangeAppointmentStatusDto,
    @CurrentUser() user: CurrentUserPayload): Promise<AppointmentDto> {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST);
    return this.appointments.changeStatus(id, dto, user);
  }
}

@ApiTags('appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('patients/:id/appointments')
export class PatientAppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  @ApiOkResponse({ type: AppointmentDto, isArray: true })
  findAll(@Param('id', ParseIntPipe) patientId: number,
    @CurrentUser() user: CurrentUserPayload): Promise<AppointmentDto[]> {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST, Role.DOCTOR);
    return this.appointments.findPatientAppointments(patientId, user);
  }
}
