import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { getErrorMessage, NETWORK_ERROR_MESSAGE } from './client';

const withResponse = (data: unknown) =>
  new AxiosError('xato', 'ERR_BAD_RESPONSE', undefined, undefined, {
    data,
    status: 409,
    statusText: 'Conflict',
    headers: {},
    config: { headers: new AxiosHeaders() },
  });

describe('getErrorMessage', () => {
  it('backend message matnini qaytaradi', () => {
    const error = withResponse({
      statusCode: 409,
      code: 'CONFLICT',
      message: 'Shifokor bu vaqtda band',
    });
    expect(getErrorMessage(error)).toBe('Shifokor bu vaqtda band');
  });

  it('validatsiya massividan birinchi xabarni oladi', () => {
    expect(getErrorMessage(withResponse({ message: ["Telefon noto'g'ri", 'Ism majburiy'] }))).toBe(
      "Telefon noto'g'ri",
    );
  });

  it("javob bo'lmasa umumiy matn", () => {
    expect(getErrorMessage(new AxiosError('Network Error', 'ERR_NETWORK'))).toBe(
      NETWORK_ERROR_MESSAGE,
    );
  });

  it("axios bo'lmagan xato uchun ham umumiy matn", () => {
    expect(getErrorMessage(new Error('boshqa'))).toBe(NETWORK_ERROR_MESSAGE);
    expect(getErrorMessage(withResponse({ message: '  ' }))).toBe(NETWORK_ERROR_MESSAGE);
  });
});
