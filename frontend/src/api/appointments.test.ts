import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it } from 'vitest';
import { appointmentErrorMessage } from './appointments';

const err = (status: number, data: unknown) => {
  const config = { headers: {} } as InternalAxiosRequestConfig;
  return new AxiosError('x', 'ERR', config, undefined, {
    data,
    status,
    statusText: '',
    headers: {},
    config,
  } as AxiosResponse);
};

describe('appointmentErrorMessage (T-31/T-32)', () => {
  it("409 da band vaqt Toshkent soatida qo'shiladi", () => {
    const e = err(409, {
      code: 'APPOINTMENT_DOCTOR_CONFLICT',
      message: 'Shifokor bu vaqtda band',
      details: {
        conflictWith: {
          id: 9,
          startAt: '2026-12-02T06:00:00.000Z',
          endAt: '2026-12-02T06:45:00.000Z',
        },
      },
    });
    expect(appointmentErrorMessage(e)).toBe('Shifokor bu vaqtda band: 11:00–11:45');
  });

  it('422 OUTSIDE_WORKING_HOURS — ish jadvali izohi bilan', () => {
    const e = err(422, {
      code: 'OUTSIDE_WORKING_HOURS',
      message: 'Shifokorning ish vaqtidan tashqari',
    });
    expect(appointmentErrorMessage(e)).toMatch(
      /^Tanlangan vaqt shifokorning ish jadvalidan tashqarida/,
    );
  });

  it('boshqa xato — backend matni', () => {
    expect(
      appointmentErrorMessage(
        err(422, {
          code: 'INVALID_STATUS_TRANSITION',
          message: "Bunday status o'tishi mumkin emas",
        }),
      ),
    ).toBe("Bunday status o'tishi mumkin emas");
  });
});
