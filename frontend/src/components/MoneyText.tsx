import React from 'react';
import { Typography } from 'antd';
import { formatMoney } from '../lib/format';
import { useTone } from '../lib/useTone';

const { Text } = Typography;

export interface MoneyTextProps {
  amount: number;
  colorize?: boolean;
  bold?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Pul miqdorini matn ko'rinishida ko'rsatuvchi komponent
 * Mingliklarni ajratadi va "so'm" qo'shimchasini chiqaradi.
 * Ranglar: docs/dizayn/tokenlar.md 3.5 bo'yicha WCAG AA (kamida 4.5:1):
 * - Musbat (tushum/to'lov): #15803D (5.02:1)
 * - Qarz yoki manfiy (qaytarish): #B91C1C (5.91:1)
 * - Nol: #4B5563 (7.56:1)
 */
export const MoneyText: React.FC<MoneyTextProps> = ({
  amount,
  colorize = false,
  bold = false,
  className,
  style,
}) => {
  const tone = useTone();
  const formatted = formatMoney(amount);

  let textColor: string | undefined;
  if (colorize) {
    if (amount > 0)
      textColor = tone.text('#15803D'); // Yashil (WCAG AA compliant)
    else if (amount < 0)
      textColor = tone.text('#B91C1C'); // Qizil (qarz / refund)
    else textColor = tone.text('#4B5563'); // Neytral
  }

  return (
    <Text
      strong={bold}
      className={className}
      style={{
        color: textColor,
        fontVariantNumeric: 'tabular-nums',
        ...style,
      }}
    >
      {formatted}
    </Text>
  );
};
