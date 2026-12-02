import { describe, expect, it } from 'vitest';
import { pageRoutes } from './routes';

describe('pageRoutes (arxitektura.md 5.1)', () => {
  it("jadvaldagi hamma yo'l bor", () => {
    expect(pageRoutes.map((r) => r.path).sort()).toEqual(
      [
        '/login',
        '/change-password',
        '/dashboard',
        '/calendar',
        '/queue',
        '/patients',
        '/patients/:id',
        '/doctor',
        '/visits/:id',
        '/cashier',
        '/reports',
        '/staff',
        '/settings/chairs',
        '/catalog',
        '/dev/components',
      ].sort(),
    );
  });

  it("yo'llar takrorlanmaydi va sarlavhasi bor", () => {
    expect(new Set(pageRoutes.map((r) => r.path)).size).toBe(pageRoutes.length);
    for (const r of pageRoutes) {
      expect(r.title.trim()).not.toBe('');
      expect(r.task).toMatch(/^T-\d+$/);
    }
  });
});
