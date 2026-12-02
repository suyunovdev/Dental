import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Roles } from '../common/decorators/index.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { Role } from '../generated/prisma/client.js';
import {
  CategoryDto,
  CreateCategoryDto,
  CreateServiceDto,
  ServiceItemDto,
  ServiceQueryDto,
  UpdateCategoryDto,
  UpdateServiceDto,
} from './dto/catalog.dto.js';
import { CatalogService } from './catalog.service.js';

/** api.md 4.5 — ko'rish hamma, o'zgartirish faqat ADMIN */
@ApiTags('Xizmatlar va narxlar')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  @ApiOkResponse({ type: CategoryDto, isArray: true })
  categories() {
    return this.catalog.categories();
  }

  @Post('categories')
  @Roles(Role.ADMIN)
  @ApiOkResponse({ type: CategoryDto })
  createCategory(@Body() dto: CreateCategoryDto, @CurrentUser() actor: CurrentUserPayload, @Req() req: Request) {
    return this.catalog.createCategory(dto, actor.id, req.ip);
  }

  @Patch('categories/:id')
  @Roles(Role.ADMIN)
  @ApiOkResponse({ type: CategoryDto })
  updateCategory(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() actor: CurrentUserPayload,
    @Req() req: Request,
  ) {
    return this.catalog.updateCategory(id, dto, actor.id, req.ip);
  }

  @Get('services')
  @ApiOkResponse({ type: ServiceItemDto, isArray: true })
  services(@Query() query: ServiceQueryDto) {
    return this.catalog.services(query);
  }

  @Post('services')
  @Roles(Role.ADMIN)
  @ApiOkResponse({ type: ServiceItemDto })
  createService(@Body() dto: CreateServiceDto, @CurrentUser() actor: CurrentUserPayload, @Req() req: Request) {
    return this.catalog.createService(dto, actor.id, req.ip);
  }

  @Patch('services/:id')
  @Roles(Role.ADMIN)
  @ApiOkResponse({ type: ServiceItemDto })
  updateService(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateServiceDto,
    @CurrentUser() actor: CurrentUserPayload,
    @Req() req: Request,
  ) {
    return this.catalog.updateService(id, dto, actor.id, req.ip);
  }
}
