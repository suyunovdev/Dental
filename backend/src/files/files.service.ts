import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { createReadStream, type ReadStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { MedicalAccessService } from '../auth/medical-access.service.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';
import { Prisma } from '../generated/prisma/client.js';
import type { PatientFileDto, UploadFileDto } from './dto/patient-file.dto.js';
import { detectFileType, safeOriginalName } from './file-type.js';

const include = {
  uploadedBy: { select: { id: true, fullName: true } },
} as const satisfies Prisma.PatientFileInclude;
type FileRow = Prisma.PatientFileGetPayload<{ include: typeof include }>;

const toDto = (f: FileRow): PatientFileDto => ({
  id: f.id,
  kind: f.kind,
  originalName: f.originalName,
  mimeType: f.mimeType,
  sizeBytes: f.sizeBytes,
  note: f.note,
  visitId: f.visitId,
  uploadedBy: f.uploadedBy,
  createdAt: f.createdAt.toISOString(),
});

export interface UploadedBinary {
  buffer: Buffer;
  originalname: string;
  size: number;
}

/** api.md 4.10, TZ T-40 — bemor fayllari (rentgen, rasm, hujjat) */
@Injectable()
export class FilesService {
  private readonly root: string;
  private readonly maxBytes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: MedicalAccessService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.root = resolve(config.get<string>('UPLOAD_DIR') ?? './uploads');
    this.maxBytes = (config.get<number>('MAX_UPLOAD_MB') ?? 15) * 1024 * 1024;
  }

  /** storageKey → diskdagi yo'l; UPLOAD_DIR dan tashqariga chiqmasligi tekshiriladi */
  private pathOf(storageKey: string): string {
    const full = resolve(this.root, storageKey);
    if (!full.startsWith(this.root + sep)) {
      throw new AppException(
        ErrorCode.INTERNAL_ERROR,
        HttpStatus.INTERNAL_SERVER_ERROR,
        "Fayl yo'li noto'g'ri",
      );
    }
    return full;
  }

  async upload(
    patientId: number,
    file: UploadedBinary | undefined,
    dto: UploadFileDto,
    user: CurrentUserPayload,
    ip?: string,
  ): Promise<PatientFileDto> {
    await this.access.assertCanView(user, patientId);
    if (!file?.buffer?.length) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.BAD_REQUEST,
        'Fayl tanlanmagan',
      );
    }
    if (file.size > this.maxBytes) {
      throw new AppException(
        ErrorCode.FILE_TOO_LARGE,
        HttpStatus.PAYLOAD_TOO_LARGE,
        `Fayl ${this.maxBytes / 1024 / 1024} MB dan katta`,
      );
    }
    const type = detectFileType(file.buffer);
    if (!type) {
      throw new AppException(
        ErrorCode.FILE_TYPE_NOT_ALLOWED,
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'Faqat JPEG, PNG, WEBP yoki PDF',
      );
    }
    if (dto.visitId !== undefined) {
      const visit = await this.prisma.visit.findUnique({
        where: { id: dto.visitId },
        select: { patientId: true },
      });
      if (!visit || visit.patientId !== patientId) {
        throw new AppException(
          ErrorCode.VALIDATION_ERROR,
          HttpStatus.BAD_REQUEST,
          'Tashrif shu bemorniki emas',
        );
      }
    }
    const storageKey = `patients/${patientId}/${randomUUID()}.${type.ext}`;
    const full = this.pathOf(storageKey);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, file.buffer, { flag: 'wx', mode: 0o640 });

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.patientFile.create({
        data: {
          patientId,
          visitId: dto.visitId ?? null,
          kind: dto.kind,
          originalName: safeOriginalName(file.originalname),
          mimeType: type.mime,
          sizeBytes: file.size,
          storageKey,
          note: dto.note?.trim() || null,
          uploadedById: user.id,
        },
        include,
      });
      await this.audit.log(
        {
          actorId: user.id,
          action: 'FILE_UPLOAD',
          entity: 'PatientFile',
          entityId: row.id,
          summary: `${row.kind}: ${row.originalName}`,
          ip,
        },
        tx,
      );
      return row;
    });
    return toDto(created);
  }

  async list(
    patientId: number,
    user: CurrentUserPayload,
  ): Promise<PatientFileDto[]> {
    await this.access.assertCanView(user, patientId);
    const rows = await this.prisma.patientFile.findMany({
      where: { patientId, deletedAt: null },
      include,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toDto);
  }

  async open(
    id: number,
    user: CurrentUserPayload,
    ip?: string,
  ): Promise<{
    stream: ReadStream;
    mimeType: string;
    name: string;
    size: number;
  }> {
    const f = await this.prisma.patientFile.findUnique({ where: { id } });
    if (!f || f.deletedAt)
      throw new AppException(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Fayl topilmadi',
      );
    await this.access.assertCanView(user, f.patientId);
    const full = this.pathOf(f.storageKey);
    const stream = createReadStream(full);
    await new Promise<void>((ok, fail) => {
      stream.once('open', () => ok());
      stream.once('error', () =>
        fail(
          new AppException(
            ErrorCode.NOT_FOUND,
            HttpStatus.NOT_FOUND,
            'Fayl diskda topilmadi',
          ),
        ),
      );
    });
    await this.audit.log({
      actorId: user.id,
      action: 'FILE_VIEW',
      entity: 'PatientFile',
      entityId: id,
      ip,
    });
    return {
      stream,
      mimeType: f.mimeType,
      name: f.originalName,
      size: f.sizeBytes,
    };
  }

  /** Faqat ADMIN: deletedAt qo'yiladi, disk tozalanmaydi */
  async remove(
    id: number,
    user: CurrentUserPayload,
    ip?: string,
  ): Promise<void> {
    const f = await this.prisma.patientFile.findUnique({ where: { id } });
    if (!f || f.deletedAt)
      throw new AppException(
        ErrorCode.NOT_FOUND,
        HttpStatus.NOT_FOUND,
        'Fayl topilmadi',
      );
    await this.prisma.$transaction(async (tx) => {
      await tx.patientFile.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await this.audit.log(
        {
          actorId: user.id,
          action: 'DELETE',
          entity: 'PatientFile',
          entityId: id,
          summary: f.originalName,
          ip,
        },
        tx,
      );
    });
  }
}
