import { describe, expect, it } from 'vitest';
import { extractAuditChanges, formatAuditValue } from './auditDiff';

describe('auditDiff', () => {
  it("faqat o'zgargan maydonlarni ajratadi va texnik maydonlarni o'tkazib yuboradi", () => {
    const changes = extractAuditChanges(
      {
        id: 5,
        firstName: 'Dilnoza',
        phone: '+998901234567',
        allergies: null,
        updatedAt: '2026-12-01T10:00:00Z',
      },
      {
        id: 5,
        firstName: 'Dilnoza',
        phone: '+998909998877',
        allergies: 'Lidokain',
        updatedAt: '2026-12-02T10:00:00Z',
      },
    );

    expect(changes).toEqual([
      {
        field: 'phone',
        label: 'Telefon',
        before: '+998 90 123 45 67',
        after: '+998 90 999 88 77',
      },
      {
        field: 'allergies',
        label: 'Allergiya',
        before: '—',
        after: 'Lidokain',
      },
    ]);
  });

  it("yaratishda (before=null) yangi maydonlarni ko'rsatadi", () => {
    const changes = extractAuditChanges(null, {
      lastName: 'Karimova',
      gender: 'FEMALE',
      isArchived: false,
    });

    expect(changes).toEqual([
      { field: 'lastName', label: 'Familiya', before: '—', after: 'Karimova' },
      { field: 'gender', label: 'Jinsi', before: '—', after: 'Ayol' },
      { field: 'isArchived', label: 'Arxiv holati', before: '—', after: "Yo'q" },
    ]);
  });

  it("sana va bo'sh qiymatlarni to'g'ri formatlaydi", () => {
    expect(formatAuditValue('birthDate', '1990-05-15T00:00:00.000Z')).toBe('15.05.1990');
    expect(formatAuditValue('note', '')).toBe('—');
    expect(formatAuditValue('note', undefined)).toBe('—');
  });

  it("ikkala qiymat ham bo'sh bo'lsa ('— → —') qatorni ko'rsatmaydi", () => {
    const changes = extractAuditChanges(
      { note: '', phone2: null, middleName: 'Alisher' },
      { note: null, phone2: '', middleName: '' },
    );

    expect(changes).toEqual([
      { field: 'middleName', label: 'Otasining ismi', before: 'Alisher', after: '—' },
    ]);
  });
});
