import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { FilesController, PatientFilesController } from './files.controller.js';
import { FilesService } from './files.service.js';

@Module({
  imports: [
    AuditModule,
    AuthModule,
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // storage/dest berilmasa multer faylni xotirada (buffer) saqlaydi — tur tekshiruvidan oldin diskka yozilmaydi
        limits: {
          fileSize: (config.get<number>('MAX_UPLOAD_MB') ?? 15) * 1024 * 1024,
          files: 1,
          fields: 10,
        },
      }),
    }),
  ],
  controllers: [PatientFilesController, FilesController],
  providers: [FilesService],
})
export class FilesModule {}
