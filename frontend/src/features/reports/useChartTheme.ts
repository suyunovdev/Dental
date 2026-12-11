import { useMemo } from 'react';
import { useTone } from '@/lib/useTone';
import { METHOD_COLORS } from './money';

/** recharts ranglari CSS tokenlarni bilmaydi: o'q, to'r, oyna va ustunlar shu yerdan olinadi. */
export function useChartTheme() {
  const tone = useTone();
  return useMemo(
    () => ({
      grid: tone.dark ? '#2B3A3F' : '#CCCCCC',
      axis: tone.dark ? '#50636A' : '#666666',
      tick: { fill: tone.dark ? '#A9B7B8' : '#4B5563' },
      tooltip: {
        cursor: { fill: tone.dark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)' },
        contentStyle: {
          background: 'var(--ant-color-bg-elevated)',
          border: '1px solid var(--ant-color-border)',
          borderRadius: 8,
        },
        labelStyle: { color: 'var(--ant-color-text)' },
      },
      methods: {
        cash: tone.line(METHOD_COLORS.cash),
        card: tone.line(METHOD_COLORS.card),
        transfer: tone.line(METHOD_COLORS.transfer),
      },
    }),
    [tone],
  );
}
