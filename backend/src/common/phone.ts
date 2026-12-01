export function normalizePhone(input: string): string | null {
  const value = input.trim();
  if (!value || !/^\+?[\d\s()-]+$/.test(value)) {
    return null;
  }

  const digits = value.replace(/\D/g, '');
  if (digits.length === 9) {
    return `+998${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('998')) {
    return `+${digits}`;
  }
  return null;
}
