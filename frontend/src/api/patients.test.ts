import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';
import { api } from './client';
import { ApiError, createPatient, getPatients, updatePatient } from './patients';

const original = api.defaults.adapter;
afterEach(() => {
  api.defaults.adapter = original;
});

const respond = (config: InternalAxiosRequestConfig, status: number, data: unknown) =>
  ({ data, status, statusText: String(status), headers: {}, config }) as AxiosResponse;

describe('Bemorlar API (haqiqiy backend, api.md 4.4)', () => {
  it("ro'yxat: archived faqat true bo'lsa yuboriladi, bo'sh qidiruv yuborilmaydi", async () => {
    let params: Record<string, unknown> = {};
    api.defaults.adapter = async (config) => {
      params = config.params;
      return respond(config, 200, { items: [], total: 0, page: 1, pageSize: 20 });
    };
    await getPatients({ search: '  ', page: 1, pageSize: 20, archived: false });
    expect(params).toEqual({ search: undefined, archived: undefined, page: 1, pageSize: 20 });
    await getPatients({ search: 'Ali', includeArchived: true });
    expect(params).toMatchObject({ search: 'Ali', archived: true });
  });

  it('PATIENT_DUPLICATE: ApiError, existingPatientId forma uchun', async () => {
    api.defaults.adapter = async (config) => {
      throw new AxiosError(
        '409',
        'ERR_BAD_REQUEST',
        config,
        undefined,
        respond(config, 409, {
          statusCode: 409,
          code: 'PATIENT_DUPLICATE',
          message: 'Shu telefon va ism bilan bemor bor',
          details: { existingId: 7 },
        }),
      );
    };
    const error = await createPatient({
      firstName: 'Ali',
      lastName: 'Valiyev',
      phone: '901234567',
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      statusCode: 409,
      code: 'PATIENT_DUPLICATE',
      message: 'Shu telefon va ism bilan bemor bor',
      details: { existingId: 7, existingPatientId: 7 },
    });
  });

  it('shifokor nomidan faqat allergiya yuboriladi', async () => {
    let body: unknown;
    api.defaults.adapter = async (config) => {
      body = JSON.parse(config.data as string);
      return respond(config, 200, {});
    };
    await updatePatient(1, { firstName: 'X', allergies: 'Penitsillin' }, 'DOCTOR');
    expect(body).toEqual({ allergies: 'Penitsillin' });
    await updatePatient(1, { firstName: 'X', middleName: null, note: undefined }, 'RECEPTIONIST');
    expect(body).toEqual({ firstName: 'X', middleName: null });
  });

  it('tarmoq xatosi ham ApiError', async () => {
    api.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    };
    await expect(getPatients()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
