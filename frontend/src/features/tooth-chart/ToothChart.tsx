import { useState } from 'react';
import { Flex, Segmented, Tooltip, Typography } from 'antd';
import type { ToothState } from '@/api/visits';
import { TOOTH_STATUS_MAP } from '@/lib/labels';
import { useTone } from '@/lib/useTone';
import { PERMANENT_ROWS, PRIMARY_ROWS } from './fdi';

interface Props {
  teeth: ToothState[];
  selected?: number | null;
  onSelect?: (tooth: number) => void;
  /** Planshetda tugma >= 40 px (docs/dizayn/ekranlar.md, 10-bo'lim) */
  size?: number;
}

/** FDI tish formulasi: doimiy 11–48 / sut 51–85, 9 holat rang va kod bilan (T-41) */
export default function ToothChart({ teeth, selected, onSelect, size = 40 }: Props) {
  const [dentition, setDentition] = useState<'permanent' | 'primary'>('permanent');
  const tone = useTone();
  const byTooth = new Map(teeth.map((t) => [t.toothNumber, t]));
  const rows = dentition === 'permanent' ? PERMANENT_ROWS : PRIMARY_ROWS;

  const tooth = (n: number) => {
    const state = byTooth.get(n);
    const meta = TOOTH_STATUS_MAP[state?.status ?? 'HEALTHY'];
    const colors = tone.status(meta);
    const active = selected === n;
    return (
      <Tooltip
        key={n}
        title={`${n} — ${meta.label}${state?.note ? `: ${state.note}` : ''}`}
        mouseEnterDelay={0.3}
      >
        <button
          type="button"
          aria-label={`Tish ${n}, ${meta.label}`}
          aria-pressed={active}
          onClick={() => onSelect?.(n)}
          disabled={!onSelect}
          style={{
            width: size,
            height: size + 8,
            borderRadius: 8,
            border: `${active ? 3 : 1}px solid ${active ? 'var(--ant-color-primary)' : colors.borderColor}`,
            background: colors.background,
            color: colors.color,
            cursor: onSelect ? 'pointer' : 'default',
            padding: 0,
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <div style={{ fontSize: 11, opacity: 0.85 }}>{n}</div>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{meta.code}</div>
        </button>
      </Tooltip>
    );
  };

  return (
    <Flex vertical gap={8} align="center">
      <Segmented
        size="small"
        value={dentition}
        onChange={(v) => setDentition(v as 'permanent' | 'primary')}
        options={[
          { value: 'permanent', label: 'Doimiy (11–48)' },
          { value: 'primary', label: 'Sut (51–85)' },
        ]}
      />
      <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
        <Flex vertical gap={10}>
          {rows.map((row, i) => (
            <Flex key={i} gap={4} justify="center">
              {row.slice(0, row.length / 2).map(tooth)}
              <div
                style={{
                  width: 12,
                  borderLeft: '2px dashed var(--ant-color-border)',
                  margin: '0 4px',
                }}
              />
              {row.slice(row.length / 2).map(tooth)}
            </Flex>
          ))}
        </Flex>
      </div>
      <Flex gap={10} wrap justify="center">
        {Object.entries(TOOTH_STATUS_MAP).map(([k, m]) => (
          <Typography.Text key={k} type="secondary" style={{ fontSize: 12 }}>
            <span
              style={{
                display: 'inline-block',
                minWidth: 22,
                padding: '0 4px',
                marginRight: 4,
                borderRadius: 4,
                background: tone.status(m).background,
                color: tone.status(m).color,
                border: `1px solid ${tone.status(m).borderColor}`,
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              {m.code}
            </span>
            {m.label}
          </Typography.Text>
        ))}
      </Flex>
    </Flex>
  );
}
