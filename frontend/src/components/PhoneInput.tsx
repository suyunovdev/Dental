import React, { useState } from 'react';
import { Input, Space } from 'antd';
import type { InputProps } from 'antd';
import { extractLocalPhoneDigits, formatLocalDigits, normalizePhone, phoneValueToLocalDigits } from '../lib/format';

export interface PhoneInputProps extends Omit<InputProps, 'value' | 'onChange'> {
  value?: string;
  onChange?: (normalizedPhone: string) => void;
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
  style,
  className,
  ...rest
}) => {
  const toDisplay = (v?: string) => (v ? formatLocalDigits(phoneValueToLocalDigits(v)) : '');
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
    <Space.Compact style={{ width: '100%', ...style }} className={className}>
      <Space.Addon disabled={disabled} status={status}>
        +998
      </Space.Addon>
      <Input
        value={displayValue}
        onChange={handleChange}
        placeholder={placeholder}
        // maxLength qo'yilmaydi: "+998 93 555 44 33" paste qilinganda brauzer uni 12 belgida kesib,
        // raqamni buzardi. 9 raqamdan ortig'ini extractLocalPhoneDigits o'zi kesadi.
        disabled={disabled}
        status={status}
        {...rest}
      />
    </Space.Compact>
  );
};
