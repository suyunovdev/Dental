import { afterEach, describe, expect, it } from 'vitest';
import { formatMoney } from '@/lib/format';
import * as mock from './catalog.mock';

afterEach(() => mock.resetMockCatalog());

describe('preyskurant mock (api.md 4.5)', () => {
  it("toifalar sortOrder bo'yicha", async () => {
    const list = await mock.categories();
    expect(list.map((c) => c.name)).toEqual([
      'Terapiya',
      'Jarrohlik',
      'Ortodontiya',
      'Gigiyena',
      'Protezlash',
    ]);
  });

  it('toifa, qidiruv va nofaollar filtri', async () => {
    const therapy = await mock.services({ categoryId: 1 });
    expect(therapy).toHaveLength(4);
    expect(therapy[0].categoryName).toBe('Terapiya');

    const hygiene = await mock.services({ categoryId: 4 });
    expect(hygiene.map((s) => s.code)).toEqual(['G-01', 'G-02']);
    expect(await mock.services({ categoryId: 4, includeInactive: true })).toHaveLength(3);

    expect((await mock.services({ search: 'plomba' })).map((s) => s.id)).toEqual([2, 4]);
    expect((await mock.services({ search: 'j-02' })).map((s) => s.id)).toEqual([6]);
  });

  it('bir toifada takroriy nom → 409 CONFLICT', async () => {
    await expect(
      mock.createService({ categoryId: 1, name: " ko'rik va MASLAHAT ", price: 1000 }),
    ).rejects.toMatchObject({ response: { status: 409, data: { code: 'CONFLICT' } } });
  });

  it('band kod → 409, manfiy narx → 400', async () => {
    await expect(
      mock.createService({ categoryId: 2, name: 'Yangi', price: 1000, code: 't-01' }),
    ).rejects.toMatchObject({ response: { status: 409 } });
    await expect(
      mock.createService({ categoryId: 2, name: 'Yangi', price: -5 }),
    ).rejects.toMatchObject({ response: { status: 400 } });
  });

  it("narx o'zgaradi va \"350 000 so'm\" ko'rinishida chiqadi", async () => {
    const s = await mock.updateService(2, { price: 375000 });
    expect(s.price).toBe(375000);
    expect(formatMoney(s.price)).toBe("375 000 so'm");
  });

  it("nofaol toifadagi xizmat umumiy ro'yxatda ko'rinmaydi", async () => {
    const all = await mock.services({});
    expect(all.map((s) => s.code)).not.toContain('P-01');
    expect((await mock.services({ includeInactive: true })).map((s) => s.code)).toContain('P-01');
  });

  it("nofaol qilingan xizmat oddiy ro'yxatda ko'rinmaydi", async () => {
    await mock.updateService(1, { isActive: false });
    expect((await mock.services({ categoryId: 1 })).map((s) => s.id)).not.toContain(1);
  });
});
