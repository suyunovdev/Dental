import { describe, expect, it } from 'vitest';
import { detectFileType, safeOriginalName } from './file-type.js';

const buf = (...bytes: number[]) =>
  Buffer.from([...bytes, 0, 0, 0, 0, 0, 0, 0, 0]);

describe('detectFileType (T-40)', () => {
  it('JPEG, PNG, WEBP, PDF ni birinchi baytlardan taniydi', () => {
    expect(detectFileType(buf(0xff, 0xd8, 0xff, 0xe0))?.mime).toBe(
      'image/jpeg',
    );
    expect(
      detectFileType(buf(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.ext,
    ).toBe('png');
    expect(
      detectFileType(Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ', 'latin1'))
        ?.ext,
    ).toBe('webp');
    expect(detectFileType(Buffer.from('%PDF-1.7\n', 'latin1'))?.mime).toBe(
      'application/pdf',
    );
  });

  it('.jpg deb nomlangan .exe (MZ), SVG, HTML va RIFF/WAVE rad etiladi', () => {
    expect(
      detectFileType(Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'latin1')),
    ).toBeNull();
    expect(
      detectFileType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">')),
    ).toBeNull();
    expect(detectFileType(Buffer.from('<!doctype html><script>'))).toBeNull();
    expect(
      detectFileType(Buffer.from('RIFF\x10\x00\x00\x00WAVEfmt ', 'latin1')),
    ).toBeNull();
    expect(detectFileType(Buffer.from([0xff, 0xd8]))).toBeNull();
  });

  it("asl nomdan yo'l va boshqaruv belgilari olib tashlanadi, 200 belgigacha", () => {
    expect(safeOriginalName('../../etc/passwd')).toBe('....etcpasswd');
    expect(safeOriginalName('a\\b\u0000c.jpg')).toBe('abc.jpg');
    expect(safeOriginalName('x'.repeat(300))).toHaveLength(200);
    expect(safeOriginalName(undefined)).toBe('fayl');
  });
});
