import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser, Roles } from '../common/decorators/index.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { Role } from '../generated/prisma/client.js';
import {
  CreatePlanDto,
  CreatePlanItemDto,
  TreatmentPlanDto,
  UpdatePlanDto,
  UpdatePlanItemDto,
} from './dto/treatment-plan.dto.js';
import { TreatmentPlansService } from './treatment-plans.service.js';

/** api.md 4.9 — davolash rejasi. O'qish: DOCTOR (o'z bemori), ADMIN; o'zgartirish: DOCTOR */
@ApiTags('Davolash rejasi')
@ApiBearerAuth()
@Controller('patients/:id/treatment-plans')
export class PatientPlansController {
  constructor(private readonly plans: TreatmentPlansService) {}

  @Get()
  @Roles(Role.DOCTOR, Role.ADMIN)
  @ApiOkResponse({ type: TreatmentPlanDto, isArray: true })
  list(
    @Param('id', ParseIntPipe) patientId: number,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.plans.list(patientId, user);
  }

  @Post()
  @Roles(Role.DOCTOR)
  @ApiCreatedResponse({ type: TreatmentPlanDto })
  create(
    @Param('id', ParseIntPipe) patientId: number,
    @Body() dto: CreatePlanDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.plans.create(patientId, dto, user);
  }
}

@ApiTags('Davolash rejasi')
@ApiBearerAuth()
@Controller('treatment-plans')
export class TreatmentPlansController {
  constructor(private readonly plans: TreatmentPlansService) {}

  @Get(':id')
  @Roles(Role.DOCTOR, Role.ADMIN)
  @ApiOkResponse({ type: TreatmentPlanDto })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.plans.findOne(id, user);
  }

  @Patch(':id')
  @Roles(Role.DOCTOR)
  @ApiOkResponse({ type: TreatmentPlanDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePlanDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.plans.update(id, dto, user);
  }

  @Post(':id/items')
  @Roles(Role.DOCTOR)
  @ApiCreatedResponse({ type: TreatmentPlanDto })
  addItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreatePlanItemDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.plans.addItem(id, dto, user);
  }

  @Patch(':id/items/:itemId')
  @Roles(Role.DOCTOR)
  @ApiOkResponse({ type: TreatmentPlanDto })
  updateItem(
    @Param('id', ParseIntPipe) id: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: UpdatePlanItemDto,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.plans.updateItem(id, itemId, dto, user);
  }
}
