/** Grafik o'qi uchun qisqa ko'rinish: 1 200 000 → "1,2 mln", 350 000 → "350 ming" (T-51, 4-band) */
export function shortMoney(n: number): string {
  const abs = Math.abs(n);
  const fmt = (v: number) => v.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  if (abs >= 1_000_000_000) return `${fmt(n / 1_000_000_000)} mlrd`;
  if (abs >= 1_000_000) return `${fmt(n / 1_000_000)} mln`;
  if (abs >= 1_000) return `${fmt(n / 1_000)} ming`;
  return String(n);
}

export const fullMoney = (n: number) => `${n.toLocaleString('ru-RU').replace(/[\s,]/g, ' ')} so'm`;

/** Usullar ranglari (labels.ts PAYMENT_METHOD_MAP bilan mos) */
export const METHOD_COLORS = {
  cash: '#15803D',
  card: '#1D4ED8',
  transfer: '#6D28D9',
  refunds: '#B91C1C',
} as const;
