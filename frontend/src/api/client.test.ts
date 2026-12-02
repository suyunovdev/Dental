import {
  AxiosError,
  AxiosHeaders,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  api,
  getErrorMessage,
  NETWORK_ERROR_MESSAGE,
  setAccessToken,
  setOnSessionExpired,
  TOO_MANY_REQUESTS_MESSAGE,
} from './client';

const response = (status: number, data: unknown, config?: InternalAxiosRequestConfig) =>
  ({
    data,
    status,
    statusText: String(status),
    headers: {},
    config: config ?? { headers: new AxiosHeaders() },
  }) as AxiosResponse;

const withResponse = (data: unknown, status = 409) =>
  new AxiosError('xato', 'ERR_BAD_RESPONSE', undefined, undefined, response(status, data));

describe('getErrorMessage', () => {
  it('backend message matnini qaytaradi', () => {
    const error = withResponse({ statusCode: 409, code: 'CONFLICT', message: 'Shifokor band' });
    expect(getErrorMessage(error)).toBe('Shifokor band');
  });

  it('validatsiya massividan birinchi xabarni oladi', () => {
    expect(getErrorMessage(withResponse({ message: ["Telefon noto'g'ri", 'Ism majburiy'] }))).toBe(
      "Telefon noto'g'ri",
    );
  });

  it('429 uchun "juda ko\'p urinish" matni', () => {
    expect(getErrorMessage(withResponse({ message: 'ThrottlerException' }, 429))).toBe(
      TOO_MANY_REQUESTS_MESSAGE,
    );
  });

  it("javob bo'lmasa umumiy matn", () => {
    expect(getErrorMessage(new AxiosError('Network Error', 'ERR_NETWORK'))).toBe(
      NETWORK_ERROR_MESSAGE,
    );
    expect(getErrorMessage(new Error('boshqa'))).toBe(NETWORK_ERROR_MESSAGE);
    expect(getErrorMessage(withResponse({ message: '  ' }))).toBe(NETWORK_ERROR_MESSAGE);
  });
});

describe('401 → refresh → qayta urinish', () => {
  const originalAdapter = api.defaults.adapter;
  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    setAccessToken(null);
    setOnSessionExpired(() => {});
  });

  it("bir vaqtdagi 3 ta 401 uchun refresh bir marta chaqiriladi va token qo'shiladi", async () => {
    let refreshCalls = 0;
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 10));
        return response(200, { accessToken: 'yangi' }, config);
      }
      if (config.headers.Authorization !== 'Bearer yangi') {
        throw new AxiosError(
          '401',
          'ERR_BAD_REQUEST',
          config,
          undefined,
          response(401, {}, config),
        );
      }
      return response(200, { url: config.url }, config);
    };
    setAccessToken('eski');

    const results = await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);

    expect(refreshCalls).toBe(1);
    expect(results.map((r) => r.data.url)).toEqual(['/a', '/b', '/c']);
  });

  it('refresh yiqilsa sessiya tugaydi va asl xato qaytadi', async () => {
    const expired = vi.fn();
    setOnSessionExpired(expired);
    api.defaults.adapter = async (config) => {
      throw new AxiosError('401', 'ERR_BAD_REQUEST', config, undefined, response(401, {}, config));
    };

    await expect(api.get('/a')).rejects.toMatchObject({ response: { status: 401 } });
    expect(expired).toHaveBeenCalledTimes(1);
  });

  it('INVALID_CREDENTIALS (joriy parol xato) uchun refresh qilinmaydi va sessiya tugamaydi', async () => {
    let refreshCalls = 0;
    const expired = vi.fn();
    setOnSessionExpired(expired);
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') refreshCalls += 1;
      throw new AxiosError(
        '401',
        'ERR_BAD_REQUEST',
        config,
        undefined,
        response(401, { code: 'INVALID_CREDENTIALS', message: "Joriy parol noto'g'ri" }, config),
      );
    };

    await expect(api.post('/auth/change-password', {})).rejects.toBeInstanceOf(AxiosError);
    expect(refreshCalls).toBe(0);
    expect(expired).not.toHaveBeenCalled();
  });

  it("login so'rovida 401 refresh qilinmaydi", async () => {
    let refreshCalls = 0;
    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') refreshCalls += 1;
      throw new AxiosError('401', 'ERR_BAD_REQUEST', config, undefined, response(401, {}, config));
    };

    await expect(api.post('/auth/login', {})).rejects.toBeInstanceOf(AxiosError);
    expect(refreshCalls).toBe(0);
  });
});
