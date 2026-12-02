import { ForbiddenException, Injectable } from '@nestjs/common';
import { Role } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CurrentUserPayload } from '../common/decorators/current-user.decorator.js';

@Injectable()
export class MedicalAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertCanView(user: CurrentUserPayload, patientId: number): Promise<void> {
    if (user.roles.includes(Role.ADMIN)) return;
    if (user.roles.includes(Role.DOCTOR)) {
      const [appointment, visit] = await Promise.all([
        this.prisma.appointment.findFirst({ where: { patientId, doctorId: user.id }, select: { id: true } }),
        this.prisma.visit.findFirst({ where: { patientId, doctorId: user.id }, select: { id: true } }),
      ]);
      if (appointment || visit) return;
    }
    throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Tibbiy kartani ko‘rishga ruxsat yo‘q' });
  }
}
