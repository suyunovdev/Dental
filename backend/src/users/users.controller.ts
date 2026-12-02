import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Roles } from '../common/decorators/index.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { ApiPaginatedResponse } from '../common/dto/pagination.dto.js';
import { Role } from '../generated/prisma/client.js';
import { CreateUserDto, ResetPasswordDto, UpdateUserDto, UserDto } from './dto/index.js';
import { DoctorShortDto } from './dto/doctor-short.dto.js';
import { UserQueryDto } from './dto/user-query.dto.js';
import { UsersService } from './users.service.js';

/** api.md 4.2 — xodimlar. Hammasi faqat ADMIN. */
@ApiTags('Xodimlar')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: "Xodimlar ro'yxati (qidiruv, rol, holat, sahifalash)" })
  @ApiPaginatedResponse(UserDto)
  findAll(@Query() query: UserQueryDto) {
    return this.usersService.findAll(query);
  }

  @Get(':id')
  @ApiOkResponse({ type: UserDto })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: "Xodim qo'shish (mustChangePassword = true)" })
  @ApiOkResponse({ type: UserDto })
  create(@Body() dto: CreateUserDto, @CurrentUser() actor: CurrentUserPayload, @Req() req: Request) {
    return this.usersService.create(dto, actor.id, req.ip);
  }

  @Patch(':id')
  @ApiOkResponse({ type: UserDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: CurrentUserPayload,
    @Req() req: Request,
  ) {
    return this.usersService.update(id, dto, actor.id, req.ip);
  }

  @Post(':id/block')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bloklash: hamma sessiyalari yopiladi' })
  @ApiOkResponse({ type: UserDto })
  block(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: CurrentUserPayload, @Req() req: Request) {
    return this.usersService.block(id, actor.id, req.ip);
  }

  @Post(':id/unblock')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: UserDto })
  unblock(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: CurrentUserPayload, @Req() req: Request) {
    return this.usersService.unblock(id, actor.id, req.ip);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Parolni tiklash: mustChangePassword = true, sessiyalar yopiladi' })
  @ApiNoContentResponse()
  async resetPassword(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() actor: CurrentUserPayload,
    @Req() req: Request,
  ) {
    await this.usersService.resetPassword(id, dto.newPassword, actor.id, req.ip);
  }
}

/** api.md 4.2 — GET /doctors: hamma kirgan xodim (taqvim, qabul oynasi uchun) */
@ApiTags('Xodimlar')
@ApiBearerAuth()
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Faol shifokorlar' })
  @ApiOkResponse({ type: DoctorShortDto, isArray: true })
  findDoctors() {
    return this.usersService.findDoctors();
  }
}
