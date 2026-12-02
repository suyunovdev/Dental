import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Param,
  ParseIntPipe,
  PayloadTooLargeException,
  Post,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
  type Type,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser, Roles } from '../common/decorators/index.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { Role } from '../generated/prisma/client.js';
import {
  PatientFileDto,
  UPLOAD_BODY,
  UploadFileDto,
} from './dto/patient-file.dto.js';
import { FilesService, type UploadedBinary } from './files.service.js';

/** multer limiti oshsa — o'zbekcha FILE_TOO_LARGE (multer o'zi inglizcha "File too large" beradi) */
@Injectable()
export class UploadInterceptor
  extends (FileInterceptor('file') as Type<NestInterceptor>)
  implements NestInterceptor
{
  async intercept(context: ExecutionContext, next: CallHandler) {
    try {
      return await super.intercept(context, next);
    } catch (e) {
      if (e instanceof PayloadTooLargeException) {
        throw new AppException(
          ErrorCode.FILE_TOO_LARGE,
          HttpStatus.PAYLOAD_TOO_LARGE,
          'Fayl hajmi ruxsat etilganidan katta (15 MB)',
        );
      }
      throw e;
    }
  }
}

@ApiTags('Fayllar')
@ApiBearerAuth()
@Controller('patients/:id/files')
export class PatientFilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @Roles(Role.DOCTOR, Role.ADMIN)
  @UseInterceptors(UploadInterceptor)
  @ApiConsumes('multipart/form-data')
  @ApiBody(UPLOAD_BODY)
  @ApiCreatedResponse({ type: PatientFileDto })
  upload(
    @Param('id', ParseIntPipe) patientId: number,
    @UploadedFile() file: UploadedBinary | undefined,
    @Body() dto: UploadFileDto,
    @CurrentUser() user: CurrentUserPayload,
    @Req() req: Request,
  ) {
    return this.files.upload(patientId, file, dto, user, req.ip);
  }

  @Get()
  @Roles(Role.DOCTOR, Role.ADMIN)
  @ApiOkResponse({ type: PatientFileDto, isArray: true })
  list(
    @Param('id', ParseIntPipe) patientId: number,
    @CurrentUser() user: CurrentUserPayload,
  ) {
    return this.files.list(patientId, user);
  }
}

@ApiTags('Fayllar')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Get(':id/content')
  @Roles(Role.DOCTOR, Role.ADMIN)
  @ApiProduces('image/jpeg', 'image/png', 'image/webp', 'application/pdf')
  @ApiOkResponse({ description: "Faylning o'zi (inline)" })
  async content(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: CurrentUserPayload,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const f = await this.files.open(id, user, req.ip);
    res.set({
      'Content-Type': f.mimeType,
      'Content-Length': String(f.size),
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    return new StreamableFile(f.stream);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: CurrentUserPayload,
    @Req() req: Request,
  ) {
    await this.files.remove(id, user, req.ip);
  }
}
