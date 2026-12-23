import { formatDate, formatPhone } from '@/lib/format';

export interface AuditFieldChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export const AUDIT_ACTION_META: Record<string, { label: string; color: string }> = {
  CREATE: { label: 'Yaratildi', color: 'success' },
  UPDATE: { label: 'Yangilandi', color: 'processing' },
  ARCHIVE: { label: 'Arxivlandi', color: 'warning' },
  UNARCHIVE: { label: 'Tiklandi', color: 'cyan' },
  STATUS_CHANGE: { label: "Holat o'zgardi", color: 'blue' },
};

const PATIENT_FIELD_LABELS: Record<string, string> = {
  lastName: 'Familiya',
  firstName: 'Ism',
  middleName: 'Otasining ismi',
  fullName: 'F.I.Sh.',
  birthDate: "Tug'ilgan sana",
  gender: 'Jinsi',
  phone: 'Telefon',
  phone2: "Qo'shimcha telefon",
  address: 'Manzil',
  allergies: 'Allergiya',
  note: 'Izoh',
  isArchived: 'Arxiv holati',
  telegramChatId: 'Telegram',
};

const IGNORED_FIELDS = new Set(['id', 'createdAt', 'updatedAt']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Audit qiymatini o'qishga qulay o'zbekcha matnga o'giradi */
export function formatAuditValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Ha' : "Yo'q";
  if (field === 'gender') {
    if (value === 'FEMALE') return 'Ayol';
    if (value === 'MALE') return 'Erkak';
  }
  if ((field === 'phone' || field === 'phone2') && typeof value === 'string') {
    return formatPhone(value);
  }
  if (field === 'birthDate' && typeof value === 'string') {
    return formatDate(value) || value;
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

/**
 * `before` va `after` JSON obyektlaridan faqat o'zgargan maydonlarni ajratib beradi
 */
export function extractAuditChanges(before: unknown, after: unknown): AuditFieldChange[] {
  const prev = isRecord(before) ? before : {};
  const next = isRecord(after) ? after : {};

  const keys = Array.from(new Set([...Object.keys(prev), ...Object.keys(next)]));
  const changes: AuditFieldChange[] = [];

  for (const key of keys) {
    if (IGNORED_FIELDS.has(key)) continue;
    const oldVal = prev[key];
    const newVal = next[key];
    if (Object.is(oldVal, newVal) || JSON.stringify(oldVal) === JSON.stringify(newVal)) {
      continue;
    }
    const before = formatAuditValue(key, oldVal);
    const after = formatAuditValue(key, newVal);
    // Ikkala qiymat ham bo'sh bo'lsa ("— → —"), o'quvchiga ko'rsatishning ma'nosi yo'q
    if (before === '—' && after === '—') continue;
    changes.push({
      field: key,
      label: PATIENT_FIELD_LABELS[key] ?? key,
      before,
      after,
    });
  }

  return changes;
}
