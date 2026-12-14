import React from 'react';
import { Tag } from 'antd';
import {
  APPOINTMENT_STATUS_MAP,
  TOOTH_STATUS_MAP,
  VISIT_STATUS_MAP,
  PLAN_STATUS_MAP,
  PLAN_ITEM_STATUS_MAP,
  PAYMENT_TYPE_MAP,
  PAYMENT_METHOD_MAP,
  ROLE_MAP,
} from '../lib/labels';
import type { StatusMeta } from '../lib/labels';
import { useTone } from '../lib/useTone';

export type StatusType =
  | 'appointment'
  | 'tooth'
  | 'visit'
  | 'plan'
  | 'planItem'
  | 'paymentType'
  | 'paymentMethod'
  | 'role';

export interface StatusTagProps {
  type: StatusType;
  value: string;
  showCode?: boolean; // Tish holati uchun FDI kodini ham ko'rsatish
  className?: string;
  style?: React.CSSProperties;
}

const MAPS: Record<StatusType, Record<string, StatusMeta & { code?: string }>> = {
  appointment: APPOINTMENT_STATUS_MAP,
  tooth: TOOTH_STATUS_MAP,
  visit: VISIT_STATUS_MAP,
  plan: PLAN_STATUS_MAP,
  planItem: PLAN_ITEM_STATUS_MAP,
  paymentType: PAYMENT_TYPE_MAP,
  paymentMethod: PAYMENT_METHOD_MAP,
  role: ROLE_MAP,
};

const UNKNOWN = { textColor: '#4B5563', bgColor: '#F3F4F6', borderColor: '#D1D5DB' };

/**
 * Loyihadagi barcha status va turlarni yagona ko'rinishda ko'rsatuvchi Tag komponenti
 * Ranglar va o'zbekcha nomlar Sanjarning tokenlari (docs/dizayn/tokenlar.md) va labels.ts dan olinadi
 */
export const StatusTag: React.FC<StatusTagProps> = ({
  type,
  value,
  showCode = false,
  className,
  style,
}) => {
  const tone = useTone();
  const meta = MAPS[type][value];
  const colors = tone.status(meta ?? UNKNOWN);
  const withCode = showCode && meta?.code && meta.code !== '—';
  const label = meta ? (withCode ? `${meta.code} · ${meta.label}` : meta.label) : value;

  return (
    <Tag
      className={className}
      style={{
        borderRadius: 4,
        color: colors.color,
        backgroundColor: colors.background,
        borderColor: colors.borderColor,
        fontWeight: 500,
        ...style,
      }}
    >
      {label}
    </Tag>
  );
};
