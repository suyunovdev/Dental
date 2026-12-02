import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles } from '../common/decorators/index.js';
import { ApiPaginatedResponse } from '../common/dto/pagination.dto.js';
import { Role } from '../generated/prisma/client.js';
import {
  DailyRevenueRowDto,
  DebtorRowDto,
  DebtorsQueryDto,
  DoctorReportRowDto,
  RangeQueryDto,
  SummaryDto,
  SummaryQueryDto,
} from './dto/report.dto.js';
import { ReportsService } from './reports.service.js';
import { buildXlsx } from './xlsx.js';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** api.md 4.12 — hisobotlar. `format=xlsx` bo'lsa Excel fayl */
@ApiTags('Hisobotlar')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  private file(res: Response, name: string, buf: Buffer) {
    res.set({
      'Content-Type': XLSX,
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(buf);
  }

  @Get('summary')
  @Roles(Role.ADMIN)
  @ApiOkResponse({ type: SummaryDto })
  summary(@Query() q: SummaryQueryDto) {
    return this.reports.summary(q.date);
  }

  @Get('daily-revenue')
  @Roles(Role.ADMIN)
  @ApiProduces('application/json', XLSX)
  @ApiOkResponse({ type: DailyRevenueRowDto, isArray: true })
  async daily(
    @Query() q: RangeQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rows = await this.reports.dailyRevenue(q.from, q.to);
    if (q.format !== 'xlsx') return rows;
    const sum = (
      k: 'cash' | 'card' | 'transfer' | 'refunds' | 'net' | 'paymentsCount',
    ) => rows.reduce((s, r) => s + r[k], 0);
    const buf = await buildXlsx({
      sheet: 'Kunlik tushum',
      title: `Kunlik tushum: ${q.from} — ${q.to}`,
      rows,
      columns: [
        {
          header: 'Sana',
          type: 'date',
          width: 12,
          value: (r) => new Date(`${r.date}T00:00:00Z`),
        },
        { header: 'Naqd', type: 'money', width: 16, value: (r) => r.cash },
        { header: 'Karta', type: 'money', width: 16, value: (r) => r.card },
        {
          header: "O'tkazma",
          type: 'money',
          width: 16,
          value: (r) => r.transfer,
        },
        {
          header: 'Qaytarilgan',
          type: 'money',
          width: 16,
          value: (r) => r.refunds,
        },
        { header: 'Sof tushum', type: 'money', width: 18, value: (r) => r.net },
        {
          header: "To'lovlar soni",
          type: 'int',
          width: 14,
          value: (r) => r.paymentsCount,
        },
      ],
      totals: [
        'Jami',
        sum('cash'),
        sum('card'),
        sum('transfer'),
        sum('refunds'),
        sum('net'),
        sum('paymentsCount'),
      ],
    });
    return this.file(res, `kunlik-tushum_${q.from}_${q.to}.xlsx`, buf);
  }

  @Get('doctors')
  @Roles(Role.ADMIN)
  @ApiProduces('application/json', XLSX)
  @ApiOkResponse({ type: DoctorReportRowDto, isArray: true })
  async doctors(
    @Query() q: RangeQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rows = await this.reports.doctors(q.from, q.to);
    if (q.format !== 'xlsx') return rows;
    const sum = (
      k:
        | 'visitsCount'
        | 'billed'
        | 'billedShare'
        | 'collected'
        | 'collectedShare',
    ) => rows.reduce((s, r) => s + r[k], 0);
    const buf = await buildXlsx({
      sheet: 'Shifokorlar',
      title: `Shifokorlar ulushi: ${q.from} — ${q.to}`,
      rows,
      columns: [
        { header: 'Shifokor', width: 28, value: (r) => r.doctor.fullName },
        {
          header: 'Tashriflar',
          type: 'int',
          width: 12,
          value: (r) => r.visitsCount,
        },
        {
          header: 'Hisoblangan summa',
          type: 'money',
          width: 20,
          value: (r) => r.billed,
        },
        {
          header: 'Ulush (hisoblangan)',
          type: 'money',
          width: 20,
          value: (r) => r.billedShare,
        },
        {
          header: 'Tushgan summa',
          type: 'money',
          width: 18,
          value: (r) => r.collected,
        },
        {
          header: 'Ulush (tushgan)',
          type: 'money',
          width: 18,
          value: (r) => r.collectedShare,
        },
      ],
      totals: [
        'Jami',
        sum('visitsCount'),
        sum('billed'),
        sum('billedShare'),
        sum('collected'),
        sum('collectedShare'),
      ],
    });
    return this.file(res, `shifokorlar_${q.from}_${q.to}.xlsx`, buf);
  }

  @Get('debtors')
  @Roles(Role.ADMIN, Role.CASHIER)
  @ApiProduces('application/json', XLSX)
  @ApiPaginatedResponse(DebtorRowDto)
  async debtors(
    @Query() q: DebtorsQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (q.format !== 'xlsx') return this.reports.debtors(q);
    const { items } = await this.reports.debtors(q, true);
    const buf = await buildXlsx({
      sheet: 'Qarzdorlar',
      title: `Qarzdorlar: ${this.reports.today()}`,
      rows: items,
      columns: [
        { header: 'Bemor', width: 32, value: (r) => r.patient.fullName },
        { header: 'Telefon', width: 16, value: (r) => r.patient.phone },
        { header: 'Qarz', type: 'money', width: 16, value: (r) => r.debt },
        {
          header: "To'lanmagan tashriflar",
          type: 'int',
          width: 22,
          value: (r) => r.unpaidVisits,
        },
        {
          header: "Eng eski to'lanmagan",
          type: 'date',
          width: 20,
          value: (r) => new Date(r.oldestUnpaidAt),
        },
        {
          header: 'Oxirgi tashrif',
          type: 'date',
          width: 16,
          value: (r) => new Date(r.lastVisitAt),
        },
      ],
      totals: [
        'Jami',
        null,
        items.reduce((s, r) => s + r.debt, 0),
        items.reduce((s, r) => s + r.unpaidVisits, 0),
        null,
        null,
      ],
    });
    return this.file(res, `qarzdorlar_${this.reports.today()}.xlsx`, buf);
  }
}
