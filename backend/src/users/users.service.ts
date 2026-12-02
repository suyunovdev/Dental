import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import { hashPassword } from '../common/password.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { Prisma, Role } from '../generated/prisma/client.js';
import type { CreateUserDto, UpdateUserDto } from './dto/index.js';
import type { UserQueryDto } from './dto/user-query.dto.js';

const LOGIN_TAKEN = 'Bu login band';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** passwordHash hech qachon javobga chiqmaydi */
  private omitHash<T extends { passwordHash: string }>(user: T): Omit<T, 'passwordHash'> {
    const { passwordHash: _, ...rest } = user;
    return rest;
  }

  /** api.md 4.2: Paginated<User>, qidiruv F.I.Sh., login va telefon bo'yicha */
  async findAll(query: UserQueryDto) {
    const page = Number(query.page) || 1;
    const pageSize = Number(query.pageSize) || 20;
    const search = query.search?.trim();
    const where: Prisma.UserWhereInput = {
      ...(query.role && { roles: { has: query.role } }),
      ...(query.isActive !== undefined && { isActive: query.isActive }),
      ...(search && {
        OR: [
          { fullName: { contains: search, mode: 'insensitive' } },
          { username: { contains: search.toLowerCase() } },
          { phone: { contains: search.replace(/\s/g, '') } },
        ],
      }),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: items.map((u) => this.omitHash(u)), total, page, pageSize };
  }

  /** api.md 4.2: GET /doctors — faqat faol shifokorlar, DoctorShort */
  async findDoctors() {
    return this.prisma.user.findMany({
      where: { roles: { has: Role.DOCTOR }, isActive: true },
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true, specialty: true, color: true },
    });
  }

  async findOne(id: number) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new AppException(ErrorCode.NOT_FOUND, HttpStatus.NOT_FOUND, 'Xodim topilmadi');
    }
    return this.omitHash(user);
  }

  async create(dto: CreateUserDto, actorId: number, ip?: string) {
    const username = dto.username.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { username } });
    if (existing) {
      throw new AppException(ErrorCode.CONFLICT, HttpStatus.CONFLICT, LOGIN_TAKEN);
    }
    const isDoctor = dto.roles.includes(Role.DOCTOR);
    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        username,
        passwordHash: await hashPassword(dto.password),
        phone: dto.phone || null,
        roles: dto.roles,
        specialty: isDoctor ? dto.specialty || null : null,
        color: isDoctor ? dto.color || null : null,
        sharePercent: isDoctor ? (dto.sharePercent ?? null) : null,
        mustChangePassword: true,
      },
    });
    await this.audit.log({
      actorId,
      action: 'CREATE',
      entity: 'User',
      entityId: user.id,
      summary: `Yangi xodim: ${user.username}`,
      after: { fullName: user.fullName, username: user.username, roles: user.roles },
      ip,
    });
    return this.omitHash(user);
  }

  async update(id: number, dto: UpdateUserDto, actorId: number, ip?: string) {
    const before = await this.findOne(id);
    if (dto.roles && !dto.roles.includes(Role.ADMIN)) {
      await this.assertNotLastAdmin(before, "Oxirgi faol administratordan ADMIN rolini olib bo'lmaydi");
    }
    const roles = dto.roles ?? before.roles;
    const isDoctor = roles.includes(Role.DOCTOR);
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
        ...(dto.phone !== undefined && { phone: dto.phone || null }),
        ...(dto.roles !== undefined && { roles: dto.roles }),
        ...(isDoctor
          ? {
              ...(dto.specialty !== undefined && { specialty: dto.specialty || null }),
              ...(dto.color !== undefined && { color: dto.color || null }),
              ...(dto.sharePercent !== undefined && { sharePercent: dto.sharePercent }),
            }
          : { specialty: null, color: null, sharePercent: null }),
      },
    });
    await this.audit.log({
      actorId,
      action: 'UPDATE',
      entity: 'User',
      entityId: id,
      summary: `Xodim yangilandi: ${user.username}`,
      before: before as unknown as Record<string, unknown>,
      after: this.omitHash(user) as unknown as Record<string, unknown>,
      ip,
    });
    return this.omitHash(user);
  }

  /** Bloklash: hamma sessiyalari yopiladi; o'zini va oxirgi faol ADMIN'ni bloklab bo'lmaydi */
  async block(id: number, actorId: number, ip?: string) {
    if (id === actorId) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        HttpStatus.UNPROCESSABLE_ENTITY,
        "O'zingizni bloklab bo'lmaydi",
      );
    }
    const before = await this.findOne(id);
    await this.assertNotLastAdmin(before, "Oxirgi faol administratorni bloklab bo'lmaydi");
    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { isActive: false } }),
      this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      actorId,
      action: 'BLOCK',
      entity: 'User',
      entityId: id,
      summary: `Xodim bloklandi: ${user.username}`,
      ip,
    });
    return this.omitHash(user);
  }

  async unblock(id: number, actorId: number, ip?: string) {
    await this.findOne(id);
    const user = await this.prisma.user.update({ where: { id }, data: { isActive: true } });
    await this.audit.log({
      actorId,
      action: 'UNBLOCK',
      entity: 'User',
      entityId: id,
      summary: `Xodim faollashtirildi: ${user.username}`,
      ip,
    });
    return this.omitHash(user);
  }

  /** Parolni tiklash: mustChangePassword = true, eski sessiyalar yopiladi */
  async resetPassword(id: number, newPassword: string, actorId: number, ip?: string) {
    const before = await this.findOne(id);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: { passwordHash: await hashPassword(newPassword), mustChangePassword: true },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
    await this.audit.log({
      actorId,
      action: 'RESET_PASSWORD',
      entity: 'User',
      entityId: id,
      summary: `Parol tiklandi: ${before.username}`,
      ip,
    });
  }

  private async assertNotLastAdmin(user: { id: number; roles: Role[]; isActive: boolean }, message: string) {
    if (!user.isActive || !user.roles.includes(Role.ADMIN)) return;
    const otherAdmins = await this.prisma.user.count({
      where: { roles: { has: Role.ADMIN }, isActive: true, id: { not: user.id } },
    });
    if (otherAdmins === 0) {
      throw new AppException(ErrorCode.LAST_ADMIN, HttpStatus.UNPROCESSABLE_ENTITY, message);
    }
  }
}
