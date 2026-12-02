import { describe, expect, it } from 'vitest';
import { buildTableSearchParams, parseTableSearchParams } from './useTableParams';

describe('useTableParams URL yordamchilari', () => {
  it("bo'sh query dan standart qiymatlarni qaytaradi", () => {
    const params = parseTableSearchParams(new URLSearchParams());
    expect(params).toEqual({ page: 1, pageSize: 20, search: '' });
  });

  it("noto'g'ri page/pageSize qiymatlarini e'tiborsiz qoldiradi va max 100 bilan cheklaydi", () => {
    const params = parseTableSearchParams(new URLSearchParams('page=-2&pageSize=500&search=ali'));
    expect(params).toEqual({ page: 1, pageSize: 100, search: 'ali' });
  });

  it("boshqa query parametrlarni saqlagan holda yangi URLSearchParams quradi", () => {
    const prev = new URLSearchParams('tab=archived&page=3');
    const next = buildTableSearchParams(prev, { page: 2, pageSize: 50, search: ' Karimov ' }, 20);
    expect(next.get('tab')).toBe('archived');
    expect(next.get('page')).toBe('2');
    expect(next.get('pageSize')).toBe('50');
    expect(next.get('search')).toBe('Karimov');
  });

  it("standart qiymatlarga qaytganda query parametrlarini tozalaydi", () => {
    const prev = new URLSearchParams('tab=all&page=3&pageSize=50&search=test');
    const next = buildTableSearchParams(prev, { page: 1, pageSize: 20, search: '   ' }, 20);
    expect(next.toString()).toBe('tab=all');
  });
});
