/** Fayl turini ichidagi birinchi baytlardan aniqlash (arxitektura.md 10, TZ T-40). Brauzer aytgan mimetype'ga ishonilmaydi. */
export interface DetectedType {
  mime: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  ext: 'jpg' | 'png' | 'webp' | 'pdf';
}

const startsWith = (buf: Buffer, bytes: number[], offset = 0) =>
  buf.length >= offset + bytes.length &&
  bytes.every((b, i) => buf[offset + i] === b);

export function detectFileType(buf: Buffer): DetectedType | null {
  if (startsWith(buf, [0xff, 0xd8, 0xff]))
    return { mime: 'image/jpeg', ext: 'jpg' };
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { mime: 'image/png', ext: 'png' };
  // RIFF....WEBP
  if (
    startsWith(buf, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  if (startsWith(buf, [0x25, 0x50, 0x44, 0x46, 0x2d]))
    return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}

/** Foydalanuvchi bergan nom faqat bazaga: yo'l belgilarisiz, boshqaruv belgilarisiz, <= 200 */
export function safeOriginalName(name: string | undefined): string {
  const cleaned = (name ?? '')
    .replace(/[/\\]/g, '')
    // eslint-disable-next-line no-control-regex -- boshqaruv belgilarini olib tashlash ataylab
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
  return (cleaned || 'fayl').slice(0, 200);
}
