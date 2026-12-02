import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Roles } from '../common/decorators/index.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { Role } from '../generated/prisma/client.js';
import { ChairDto, CreateChairDto, UpdateChairDto } from './dto/chair.dto.js';
import { ChairsService } from './chairs.service.js';

@ApiTags('Ish jadvali va kreslolar')
@ApiBearerAuth()
@Controller('chairs')
export class ChairsController {
  constructor(private readonly chairs: ChairsService) {}

  @Get()
  @ApiOkResponse({ type: ChairDto, isArray: true })
  findAll() {
    return this.chairs.findAll();
  }

  @Post()
  @Roles(Role.ADMIN)
  @ApiOkResponse({ type: ChairDto })
  create(@Body() dto: CreateChairDto, @CurrentUser() actor: CurrentUserPayload, @Req() req: Request) {
    return this.chairs.create(dto, actor.id, req.ip);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  @ApiOkResponse({ type: ChairDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateChairDto,
    @CurrentUser() actor: CurrentUserPayload,
    @Req() req: Request,
  ) {
    return this.chairs.update(id, dto, actor.id, req.ip);
  }
}
