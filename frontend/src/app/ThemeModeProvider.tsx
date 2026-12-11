import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  THEME_STORAGE_KEY,
  ThemeModeContext,
  parseThemeMode,
  resolveDark,
  type ThemeMode,
} from './themeMode';

const systemQuery = window.matchMedia('(prefers-color-scheme: dark)');
const subscribeSystem = (notify: () => void) => {
  systemQuery.addEventListener('change', notify);
  return () => systemQuery.removeEventListener('change', notify);
};

// localStorage yopiq bo'lishi mumkin (maxfiy oyna): unda tanlov faqat shu sahifada yashaydi
const readMode = (): ThemeMode => {
  try {
    return parseThemeMode(localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'system';
  }
};

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readMode);
  const systemDark = useSyncExternalStore(subscribeSystem, () => systemQuery.matches);
  const dark = resolveDark(mode, systemDark);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);

  // Boshqa tabda almashtirilsa, bu tab ham ergashadi
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY || e.key === null) setModeState(readMode());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const value = useMemo(
    () => ({
      mode,
      dark,
      setMode: (next: ThemeMode) => {
        setModeState(next);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // saqlab bo'lmasa ham joriy sahifada ishlayveradi
        }
      },
    }),
    [mode, dark],
  );

  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}
