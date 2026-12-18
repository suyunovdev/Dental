import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/index.js';
import { ApiPaginatedResponse } from '../common/dto/pagination.dto.js';
import { Role } from '../generated/prisma/client.js';
import { AuditService } from './audit.service.js';
import { AuditLogEntryDto, AuditLogQueryDto } from './dto/audit-log.dto.js';

/** api.md 4.13, TZ T-58 — amallar jurnali (faqat ADMIN) */
@ApiTags('Amallar jurnali')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'Amallar jurnali (yangisi birinchi, faqat ADMIN)' })
  @ApiPaginatedResponse(AuditLogEntryDto)
  findAll(@Query() query: AuditLogQueryDto) {
    return this.audit.findAll(query);
  }
}
