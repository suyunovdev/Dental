import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';

export const FILE_KINDS = ['XRAY', 'PHOTO', 'DOCUMENT'] as const;
export type FileKindValue = (typeof FILE_KINDS)[number];

export class FileUploaderDto {
  @ApiProperty() id!: number;
  @ApiProperty() fullName!: string;
}

/** api.md 3: PatientFile */
export class PatientFileDto {
  @ApiProperty() id!: number;
  @ApiProperty({ enum: FILE_KINDS }) kind!: FileKindValue;
  @ApiProperty() originalName!: string;
  @ApiProperty() mimeType!: string;
  @ApiProperty() sizeBytes!: number;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty({ type: Number, nullable: true }) visitId!: number | null;
  @ApiProperty({ type: FileUploaderDto }) uploadedBy!: FileUploaderDto;
  @ApiProperty() createdAt!: string;
}

/** multipart/form-data matn maydonlari. Faylning o'zi — `file` (UploadInterceptor, Swagger'da UPLOAD_BODY) */
export class UploadFileDto {
  @ApiProperty({ enum: FILE_KINDS }) @IsIn(FILE_KINDS) kind!: FileKindValue;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  visitId?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** Swagger uchun to'liq multipart sxemasi (`file` DTO'da emas — aks holda whitelist uni rad etadi) */
export const UPLOAD_BODY = {
  schema: {
    type: 'object',
    required: ['file', 'kind'],
    properties: {
      file: {
        type: 'string',
        format: 'binary',
        description: 'JPEG, PNG, WEBP yoki PDF, <= MAX_UPLOAD_MB',
      },
      kind: { type: 'string', enum: [...FILE_KINDS] },
      visitId: { type: 'integer' },
      note: { type: 'string', maxLength: 500 },
    },
  },
};
