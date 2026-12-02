import React, { useState } from 'react';
import { Input } from 'antd';
import type { InputProps } from 'antd';
import { normalizePhone } from '../lib/format';

export interface PhoneInputProps extends Omit<InputProps, 'value' | 'onChange'> {
  value?: string;
  onChange?: (normalizedPhone: string) => void;
}

/**
 * 9 ta raqamni "90 123 45 67" ko'rinishida formatlaydi
 */
export function formatLocalDigits(digits: string): string {
  const clean = digits.replace(/\D/g, '').slice(0, 9);
  const parts: string[] = [];

  if (clean.length > 0) parts.push(clean.slice(0, 2));
  if (clean.length > 2) parts.push(clean.slice(2, 5));
  if (clean.length > 5) parts.push(clean.slice(5, 7));
  if (clean.length > 7) parts.push(clean.slice(7, 9));

  return parts.join(' ');
}

/**
 * Kiruvchi matndan to'g'ri 9 xonali lokal qismni ajratib oladi (paste qilinganda +998/998 ni e'tiborga oladi)
 */
export function extractLocalPhoneDigits(input: string): string {
  let digits = input.replace(/\D/g, '');
  if (digits.length > 9 && digits.startsWith('998')) {
    digits = digits.slice(3);
  }
  return digits.slice(0, 9);
}

/**
 * Telefon raqami kiritish komponenti
 * +998 prefiksi va "90 123 45 67" maskasi bilan ta'minlaydi.
 * Tashqariga doim normallashtirilgan (+998XXXXXXXXX) qiymatni qaytaradi.
 */
export const PhoneInput: React.FC<PhoneInputProps> = ({
  value,
  onChange,
  disabled,
  status,
  placeholder = '90 123 45 67',
  ...rest
}) => {
  const toDisplay = (v?: string) => (v ? formatLocalDigits(extractLocalPhoneDigits(v)) : '');
  const [displayValue, setDisplayValue] = useState<string>(() => toDisplay(value));
  const [prevValue, setPrevValue] = useState(value);

  // Tashqi value o'zgarganda ichki ko'rinishni render paytida yangilaymiz (effektsiz,
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  if (value !== prevValue) {
    setPrevValue(value);
    setDisplayValue(toDisplay(value));
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputVal = e.target.value;
    const digits = extractLocalPhoneDigits(inputVal);
    const formatted = formatLocalDigits(digits);
    setDisplayValue(formatted);

    if (onChange) {
      if (digits.length === 0) {
        onChange('');
      } else {
        const normalized = normalizePhone(digits);
        onChange(normalized ?? `+998${digits}`);
      }
    }
  };

  return (
    <Input
      addonBefore="+998"
      value={displayValue}
      onChange={handleChange}
      placeholder={placeholder}
      maxLength={12} // 9 raqam + 3 probel
      disabled={disabled}
      status={status}
      style={{ width: '100%' }}
      {...rest}
    />
  );
};
