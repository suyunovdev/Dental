import {
  Body, Controller, ForbiddenException, Get, Param, ParseIntPipe,
  Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AppointmentStatus, Role } from '../generated/prisma/client.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { AppointmentDto } from './dto/appointment.dto.js';
import { AppointmentQueryDto } from './dto/appointment-query.dto.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { UpdateAppointmentDto } from './dto/update-appointment.dto.js';
import { ChangeAppointmentStatusDto } from './dto/change-appointment-status.dto.js';

// T-28 kontrakt bosqichi: haqiqiy baza logikasi keyingi commitda yoziladi.
function sampleAppointment(id = 1) {
  return {
    id,
    startAt: '2026-12-03T05:00:00.000Z',
    endAt: '2026-12-03T05:30:00.000Z',
    status: AppointmentStatus.SCHEDULED,
    note: null,
    cancelReason: null,
    arrivedAt: null,
    patient: { id: 1, fullName: 'Test Bemor', phone: '+998900000000', birthDate: null },
    doctor: { id: 1, fullName: 'Test Shifokor', specialty: null, color: null },
    chair: null,
    visitId: null,
    createdAt: '2026-12-01T00:00:00.000Z',
  } satisfies AppointmentDto;
}

function requireRole(user: CurrentUserPayload, ...roles: Role[]): void {
  if (!roles.some((role) => user.roles.includes(role))) {
    throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Ruxsat yo‘q' });
  }
}

function requireDoctorAccess(user: CurrentUserPayload, appointment: AppointmentDto): void {
  if (user.roles.includes(Role.DOCTOR) && !user.roles.includes(Role.ADMIN)
    && !user.roles.includes(Role.RECEPTIONIST) && appointment.doctor.id !== user.id) {
    throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Ruxsat yo‘q' });
  }
}

@ApiTags('appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('appointments')
export class AppointmentsController {
  @Get()
  @ApiOkResponse({ type: AppointmentDto, isArray: true })
  findAll(@Query() _query: AppointmentQueryDto, @CurrentUser() user: CurrentUserPayload): AppointmentDto[] {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST, Role.DOCTOR);
    const item = sampleAppointment();
    return user.roles.includes(Role.DOCTOR) && item.doctor.id !== user.id ? [] : [item];
  }

  @Post()
  @ApiCreatedResponse({ type: AppointmentDto })
  create(@Body() dto: CreateAppointmentDto, @CurrentUser() user: CurrentUserPayload): AppointmentDto {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST);
    return {
      ...sampleAppointment(), startAt: dto.startAt, endAt: dto.endAt,
      note: dto.note ?? null, patient: { ...sampleAppointment().patient, id: dto.patientId },
      doctor: { ...sampleAppointment().doctor, id: dto.doctorId },
      chair: dto.chairId ? { id: dto.chairId, name: 'Test Kreslo', isActive: true } : null,
    };
  }

  @Get(':id')
  @ApiOkResponse({ type: AppointmentDto })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: CurrentUserPayload): AppointmentDto {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST, Role.DOCTOR);
    const item = sampleAppointment(id);
    requireDoctorAccess(user, item);
    return item;
  }

  @Patch(':id')
  @ApiOkResponse({ type: AppointmentDto })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAppointmentDto,
    @CurrentUser() user: CurrentUserPayload): AppointmentDto {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST);
    const item = sampleAppointment(id);
    return { ...item, startAt: dto.startAt ?? item.startAt, endAt: dto.endAt ?? item.endAt,
      note: dto.note ?? item.note };
  }

  @Post(':id/status')
  @ApiOkResponse({ type: AppointmentDto })
  changeStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: ChangeAppointmentStatusDto,
    @CurrentUser() user: CurrentUserPayload): AppointmentDto {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST);
    return { ...sampleAppointment(id), status: dto.status, cancelReason: dto.reason ?? null };
  }
}

@ApiTags('appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('patients/:id/appointments')
export class PatientAppointmentsController {
  @Get()
  @ApiOkResponse({ type: AppointmentDto, isArray: true })
  findAll(@Param('id', ParseIntPipe) patientId: number,
    @CurrentUser() user: CurrentUserPayload): AppointmentDto[] {
    requireRole(user, Role.ADMIN, Role.RECEPTIONIST, Role.DOCTOR);
    const item = sampleAppointment();
    if (user.roles.includes(Role.DOCTOR) && item.doctor.id !== user.id) return [];
    return [{ ...item, patient: { ...item.patient, id: patientId } }];
  }
}
