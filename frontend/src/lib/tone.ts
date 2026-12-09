import { DOCTOR_PALETTE, type StatusMeta } from './labels';

/**
 * Ranglarning qorong'i rejimdagi juftlari.
 *
 * Manba bitta: docs/dizayn/tokenlar.md dagi yorug' ranglar (labels.ts) va shifokorning o'z rangi
 * (User.color — ixtiyoriy hex). Qorong'i variant qo'lda yozilmaydi, kontrast bo'yicha hisoblanadi:
 * matn kamida 4.5:1, chiziq va grafik kamida 3:1 (WCAG AA).
 */

type Rgb = [number, number, number];

/** Qorong'i temadagi karta foni (theme.ts colorBgContainer bilan bir xil). */
export const DARK_SURFACE = '#121B1E';
const DARK_TEXT = '#E6EDEC';
const LIGHT_TEXT = '#111827';

const toRgb = (hex: string): Rgb => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
};
const toHex = (rgb: Rgb) =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** `a` ustiga `b` dan `weight` (0..1) ulushda qo'shadi. */
export const mix = (a: string, b: string, weight: number): string => {
  const [x, y] = [toRgb(a), toRgb(b)];
  return toHex(x.map((v, i) => v + (y[i] - v) * weight) as Rgb);
};

const luminance = (hex: string) => {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Rangni fonda o'qiladigan darajagacha ochartiradi (rang tusi saqlanadi). */
export const lighten = (hex: string, bg: string, min: number): string => {
  for (let w = 0; w < 1; w += 0.05) {
    const c = mix(hex, '#FFFFFF', w);
    if (contrast(c, bg) >= min) return c;
  }
  return '#ffffff';
};

type Colors = { color: string; background: string; borderColor: string };

export function createTone(dark: boolean) {
  const tint = (hex: string): Colors => {
    const background = mix(DARK_SURFACE, lighten(hex, DARK_SURFACE, 3), 0.2);
    const color = lighten(hex, background, 6.5);
    return { color, background, borderColor: mix(DARK_SURFACE, color, 0.4) };
  };

  return {
    dark,
    /** Karta fonidagi rangli matn va ikonka. */
    text: (hex: string) => (dark ? lighten(hex, DARK_SURFACE, 5) : hex),
    /** Chiziq, nuqta va grafik ustuni. */
    line: (hex: string) => (dark ? lighten(hex, DARK_SURFACE, 3.2) : hex),
    /** Status belgisi: matn, fon, chegara. */
    status: (m: Pick<StatusMeta, 'textColor' | 'bgColor' | 'borderColor'>): Colors =>
      dark
        ? tint(m.textColor)
        : { color: m.textColor, background: m.bgColor, borderColor: m.borderColor },
    /** Taqvimdagi qabul kartasi: shifokor rangidagi yumshoq fon. */
    doctorCard: (hex: string) => {
      if (dark) return { background: tint(hex).background, color: DARK_TEXT };
      const known = DOCTOR_PALETTE.find((c) => c.color.toLowerCase() === hex.toLowerCase());
      return { background: known?.cardBg ?? `${hex}22`, color: LIGHT_TEXT };
    },
  };
}

export type Tone = ReturnType<typeof createTone>;
