import { createContext, useContext } from 'react';

/** Foydalanuvchi tanlovi. `system` — kompyuter sozlamasi bilan birga o'zgaradi. */
export type ThemeMode = 'light' | 'dark' | 'system';

/** index.html dagi birinchi chizishdan oldingi skript ham shu kalitni o'qiydi. */
export const THEME_STORAGE_KEY = 'dental-theme';

export const parseThemeMode = (raw: string | null): ThemeMode =>
  raw === 'light' || raw === 'dark' ? raw : 'system';

export const resolveDark = (mode: ThemeMode, systemDark: boolean): boolean =>
  mode === 'system' ? systemDark : mode === 'dark';

export interface ThemeModeValue {
  mode: ThemeMode;
  dark: boolean;
  setMode: (mode: ThemeMode) => void;
}

export const ThemeModeContext = createContext<ThemeModeValue>({
  mode: 'system',
  dark: false,
  setMode: () => undefined,
});

export const useThemeMode = () => useContext(ThemeModeContext);
