import React from 'react';
import { InputNumber, Space } from 'antd';
import type { InputNumberProps } from 'antd';

export interface MoneyInputProps extends Omit<InputNumberProps<number>, 'precision' | 'formatter' | 'parser'> {
  value?: number;
  onChange?: (value: number | null) => void;
  addonAfter?: React.ReactNode;
}

/**
 * Pul summasini kiritish komponenti
 * Faqat butun sonlarni qabul qiladi, mingliklarni probel bilan ajratadi va "so'm" qo'shimchasini ko'rsatadi.
 */
export const MoneyInput: React.FC<MoneyInputProps> = ({
  value,
  onChange,
  disabled,
  status,
  placeholder = '0',
  min = 0,
  addonAfter = "so'm",
  style,
  className,
  ...rest
}) => {
  const input = (
    <InputNumber<number>
      value={value}
      onChange={onChange}
      disabled={disabled}
      status={status}
      placeholder={placeholder}
      min={min}
      precision={0} // Butun son (arxitektura.md Q5)
      formatter={(val) => {
        if (val === undefined || val === null) return '';
        return `${val}`.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
      }}
      parser={(displayValue) => {
        if (!displayValue) return 0;
        const clean = displayValue.replace(/[^\d-]/g, '');
        return clean ? parseInt(clean, 10) : 0;
      }}
      style={addonAfter ? { width: '100%' } : { width: '100%', ...style }}
      className={addonAfter ? undefined : className}
      {...rest}
    />
  );

  if (!addonAfter) {
    return input;
  }

  return (
    <Space.Compact style={{ width: '100%', ...style }} className={className}>
      {input}
      <Space.Addon disabled={disabled} status={status}>
        {addonAfter}
      </Space.Addon>
    </Space.Compact>
  );
};
