import { theme } from 'antd';
import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';
import { DARK_SURFACE, contrast } from '@/lib/tone';
import { getClinicTheme, getDarkClinicTheme } from './theme';
import { THEME_STORAGE_KEY, parseThemeMode, resolveDark } from './themeMode';

describe('rejim tanlovi', () => {
  it('saqlanmagan yoki buzuq qiymat — kompyuter sozlamasi', () => {
    expect(parseThemeMode(null)).toBe('system');
    expect(parseThemeMode('binafsha')).toBe('system');
    expect(parseThemeMode('dark')).toBe('dark');
  });

  it('aniq tanlov kompyuter sozlamasidan ustun', () => {
    expect(resolveDark('system', true)).toBe(true);
    expect(resolveDark('system', false)).toBe(false);
    expect(resolveDark('light', true)).toBe(false);
    expect(resolveDark('dark', false)).toBe(true);
  });

  it("index.html skripti shu kalitni o'qiydi va foni tema bilan bir xil", () => {
    const html = indexHtml.toLowerCase();
    expect(html).toContain(`'${THEME_STORAGE_KEY}'`);
    expect(html).toContain(String(getClinicTheme().token?.colorBgLayout).toLowerCase());
    expect(html).toContain(String(getDarkClinicTheme().token?.colorBgLayout).toLowerCase());
  });
});

describe("qorong'i tema", () => {
  // Config emas, algoritmdan o'tgan haqiqiy qiymatlar: brauzerga aynan shular chiqadi
  const t = theme.getDesignToken(getDarkClinicTheme());
  const button = getDarkClinicTheme().components!.Button!;
  const surfaces = [DARK_SURFACE, t.colorBgLayout, t.colorBgElevated];

  it.each([
    'colorText',
    'colorTextSecondary',
    'colorTextTertiary',
    'colorPrimary',
    'colorSuccess',
    'colorWarning',
    'colorError',
    'colorInfo',
    'colorLink',
    'colorTextPlaceholder',
  ] as const)("%s hamma fonda o'qiladi (>= 4.5:1)", (key) => {
    for (const bg of surfaces) expect(contrast(t[key], bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("tanlangan menyu va holat fonlarida matn o'qiladi", () => {
    const pairs = [
      [t.colorPrimary, t.colorPrimaryBg],
      [t.colorSuccess, t.colorSuccessBg],
      [t.colorWarning, t.colorWarningBg],
      [t.colorError, t.colorErrorBg],
      [t.colorInfo, t.colorInfoBg],
    ];
    for (const [fg, bg] of pairs) expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("asosiy va xavfli tugma yozuvi o'qiladi", () => {
    expect(contrast(String(button.primaryColor), t.colorPrimary)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(String(button.dangerColor), t.colorError)).toBeGreaterThanOrEqual(4.5);
  });

  it("o'lcham va shrift yorug' tema bilan bir xil", () => {
    const l = theme.getDesignToken(getClinicTheme());
    expect([t.fontSize, t.fontFamily, t.borderRadius, t.controlHeight]).toEqual([
      l.fontSize,
      l.fontFamily,
      l.borderRadius,
      l.controlHeight,
    ]);
  });
});
