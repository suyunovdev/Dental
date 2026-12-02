import { afterEach, describe, expect, it } from 'vitest';
import { getErrorMessage } from './client';
import { generateTempPassword } from './users';
import * as mock from './users.mock';

afterEach(() => mock.resetMockUsers());

describe('generateTempPassword', () => {
  it('12 belgi, chalkashadigan belgilarsiz', () => {
    for (let i = 0; i < 50; i++) {
      const p = generateTempPassword();
      expect(p).toHaveLength(12);
      expect(p).not.toMatch(/[0O1lI]/);
    }
  });
});

describe('xodimlar mock (api.md 4.2)', () => {
  it("rol, holat va qidiruv bo'yicha filtr, sahifalash", async () => {
    const doctors = await mock.list({ role: 'DOCTOR', page: 1, pageSize: 20 });
    expect(doctors.items.map((u) => u.username)).toEqual(['dr_jasur', 'dr_nodira', 'dr_bobur']);

    const blocked = await mock.list({ isActive: false, page: 1, pageSize: 20 });
    expect(blocked.items.map((u) => u.username)).toEqual(['dr_bobur']);

    const found = await mock.list({ search: 'kassir', page: 1, pageSize: 20 });
    expect(found.total).toBe(1);

    const page2 = await mock.list({ page: 2, pageSize: 4 });
    expect(page2.items).toHaveLength(2);
    expect(page2.total).toBe(6);
  });

  it('band login → 409 CONFLICT', async () => {
    const dto = {
      fullName: 'Test',
      username: 'Admin',
      password: 'Parol-12345',
      roles: ['CASHIER' as const],
    };
    await expect(mock.create(dto)).rejects.toMatchObject({
      response: { status: 409, data: { code: 'CONFLICT' } },
    });
  });

  it('yangi xodim faol va login kichik harfda', async () => {
    const u = await mock.create({
      fullName: ' Yangi Kassir ',
      username: 'Kassir2',
      password: 'Parol-12345',
      roles: ['CASHIER'],
    });
    expect(u).toMatchObject({ username: 'kassir2', fullName: 'Yangi Kassir', isActive: true });
  });

  it("oxirgi faol administratorni bloklab bo'lmaydi → 422 LAST_ADMIN", async () => {
    const error = await mock.block(1).catch((e: unknown) => e);
    expect(error).toMatchObject({ response: { status: 422, data: { code: 'LAST_ADMIN' } } });
    expect(getErrorMessage(error)).toBe("Oxirgi faol administratorni bloklab bo'lmaydi");
  });

  it("ikkinchi admin faol bo'lsa bloklash mumkin", async () => {
    await mock.unblock(6); // dr_bobur: DOCTOR + ADMIN
    await expect(mock.block(1)).resolves.toMatchObject({ isActive: false });
  });
});
