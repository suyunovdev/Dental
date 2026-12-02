import { describe, expect, it } from 'vitest';
import { generateTempPassword } from './users';


describe('generateTempPassword', () => {
  it('12 belgi, chalkashadigan belgilarsiz', () => {
    for (let i = 0; i < 50; i++) {
      const p = generateTempPassword();
      expect(p).toHaveLength(12);
      expect(p).not.toMatch(/[0O1lI]/);
    }
  });
});
