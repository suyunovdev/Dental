import { ConflictException } from '@nestjs/common';
import { AppointmentStatus, Prisma } from '../generated/prisma/client.js';

export type ConflictKind = 'doctor' | 'chair';
export interface ConflictWindow { id: number; startAt: Date; endAt: Date }
const activeStatuses = [
  AppointmentStatus.SCHEDULED, AppointmentStatus.ARRIVED,
  AppointmentStatus.IN_PROGRESS, AppointmentStatus.COMPLETED,
];

export function windowsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function conflictException(kind: ConflictKind, conflictWith?: ConflictWindow): ConflictException {
  return new ConflictException({
    statusCode: 409,
    code: kind === 'doctor' ? 'APPOINTMENT_DOCTOR_CONFLICT' : 'APPOINTMENT_CHAIR_CONFLICT',
    message: kind === 'doctor' ? 'Shifokor bu vaqtda band' : 'Kreslo bu vaqtda band',
    details: conflictWith ? { conflictWith: {
      id: conflictWith.id, startAt: conflictWith.startAt.toISOString(), endAt: conflictWith.endAt.toISOString(),
    } } : {},
  });
}

export async function findAppointmentConflict(
  tx: Prisma.TransactionClient,
  doctorId: number, chairId: number | null,
  startAt: Date, endAt: Date, excludeId?: number,
): Promise<{ kind: ConflictKind; row: ConflictWindow } | null> {
  const common = {
    status: { in: activeStatuses },
    startAt: { lt: endAt }, endAt: { gt: startAt },
    ...(excludeId === undefined ? {} : { id: { not: excludeId } }),
  };
  const doctor = await tx.appointment.findFirst({
    where: { ...common, doctorId }, select: { id: true, startAt: true, endAt: true },
    orderBy: { startAt: 'asc' },
  });
  if (doctor) return { kind: 'doctor', row: doctor };
  if (chairId === null) return null;
  const chair = await tx.appointment.findFirst({
    where: { ...common, chairId }, select: { id: true, startAt: true, endAt: true },
    orderBy: { startAt: 'asc' },
  });
  return chair ? { kind: 'chair', row: chair } : null;
}

export async function assertNoAppointmentConflict(
  tx: Prisma.TransactionClient,
  doctorId: number, chairId: number | null,
  startAt: Date, endAt: Date, excludeId?: number,
): Promise<void> {
  const found = await findAppointmentConflict(tx, doctorId, chairId, startAt, endAt, excludeId);
  if (found) throw conflictException(found.kind, found.row);
}

// Prisma 7 pg adapteri 23P01 ni nested meta/cause sifatida o‘rashi mumkin.
function errorFragments(error: unknown): string {
  const fragments: string[] = [];
  const seen = new Set<object>();
  function walk(value: unknown, depth: number): void {
    if (depth > 6 || value === null || value === undefined) return;
    if (typeof value === 'string') { fragments.push(value); return; }
    if (typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    for (const key of Object.getOwnPropertyNames(value)) {
      try { walk((value as Record<string, unknown>)[key], depth + 1); } catch { /* ignore exotic errors */ }
    }
  }
  walk(error, 0);
  const all = fragments.join(' ');
  return all;
}

export function isDatabaseDeadlock(error: unknown): boolean {
  return errorFragments(error).includes('40P01');
}

export function exclusionConflictKind(error: unknown): ConflictKind | null {
  const all = errorFragments(error);
  if (!all.includes('23P01')) return null;
  if (all.includes('appointment_doctor_no_overlap')) return 'doctor';
  if (all.includes('appointment_chair_no_overlap')) return 'chair';
  return null;
}
