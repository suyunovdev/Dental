import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { AppointmentStatus, Role } from '../generated/prisma/client.js';

export interface TransitionContext {
  startAt: Date;
  doctorId: number;
  actorId: number;
  roles: Role[];
  reason?: string;
  now: Date;
  viaVisits?: boolean;
}

interface TransitionRule {
  roles: readonly Role[];
  check?: (context: TransitionContext) => boolean;
  viaVisits?: boolean;
}

const staff = [Role.ADMIN, Role.RECEPTIONIST] as const;
const doctor = [Role.DOCTOR] as const;

function tashkentDay(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

const isToday = (context: TransitionContext) =>
  tashkentDay(context.startAt) === tashkentDay(context.now);
const hasReason = (context: TransitionContext) => Boolean(context.reason?.trim());

export const STATUS_TRANSITIONS: Record<AppointmentStatus,
  Partial<Record<AppointmentStatus, TransitionRule>>> = {
  SCHEDULED: {
    ARRIVED: { roles: staff, check: isToday },
    CANCELLED: { roles: staff, check: hasReason },
    NO_SHOW: { roles: staff, check: (context) => context.startAt < context.now },
    IN_PROGRESS: { roles: doctor, check: isToday, viaVisits: true },
  },
  ARRIVED: {
    SCHEDULED: { roles: staff },
    CANCELLED: { roles: staff, check: hasReason },
    IN_PROGRESS: { roles: doctor, viaVisits: true },
  },
  IN_PROGRESS: {
    COMPLETED: { roles: doctor, viaVisits: true },
  },
  COMPLETED: {},
  CANCELLED: {},
  NO_SHOW: {
    ARRIVED: { roles: staff, check: isToday },
  },
};

export function assertStatusTransition(
  from: AppointmentStatus,
  to: AppointmentStatus,
  context: TransitionContext,
): void {
  const rule = STATUS_TRANSITIONS[from][to];
  if (!rule || Boolean(rule.viaVisits) !== Boolean(context.viaVisits)) {
    throw new UnprocessableEntityException({
      statusCode: 422, code: 'INVALID_STATUS_TRANSITION',
      message: 'Bunday status o‘tishi mumkin emas',
    });
  }
  if (!rule.roles.some((role) => context.roles.includes(role))) {
    throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Ruxsat yo‘q' });
  }
  if (rule.viaVisits && context.actorId !== context.doctorId) {
    throw new ForbiddenException({ statusCode: 403, code: 'FORBIDDEN', message: 'Ruxsat yo‘q' });
  }
  if (rule.check && !rule.check(context)) {
    throw new UnprocessableEntityException({
      statusCode: 422, code: 'INVALID_STATUS_TRANSITION',
      message: 'Bunday status otishi mumkin emas',
    });
  }
}
