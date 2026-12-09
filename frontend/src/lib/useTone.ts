import { useMemo } from 'react';
import { useThemeMode } from '@/app/themeMode';
import { createTone } from './tone';

/** Joriy rejimga mos ranglar. Komponentda hex yozish o'rniga shu ishlatiladi. */
export function useTone() {
  const { dark } = useThemeMode();
  return useMemo(() => createTone(dark), [dark]);
}
