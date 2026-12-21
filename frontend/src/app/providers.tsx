import { useMemo, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { App as AntdApp, ConfigProvider, Grid } from 'antd';
import uzUZ from 'antd/locale/uz_UZ';
import { queryClient } from './queryClient';
import { getClinicTheme, getDarkClinicTheme } from './theme';
import { ThemeModeProvider } from './ThemeModeProvider';
import { useThemeMode } from './themeMode';
import { AuthProvider } from '@/auth/AuthProvider';
import '@/lib/dayjs';

function ThemedAntd({ children }: { children: ReactNode }) {
  const { dark } = useThemeMode();
  // T-59: planshetda (xl dan tor ekran) tugma va maydonlar 40 px bo'ladi — barmoq bilan bosish qulay bo'lishi uchun
  const screens = Grid.useBreakpoint();
  const isTablet = screens.xl === false;
  const theme = useMemo(
    () => (dark ? getDarkClinicTheme(isTablet) : getClinicTheme(isTablet)),
    [dark, isTablet],
  );
  return (
    <ConfigProvider locale={uzUZ} theme={theme}>
      <AntdApp>{children}</AntdApp>
    </ConfigProvider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeModeProvider>
        <ThemedAntd>
          <AuthProvider>{children}</AuthProvider>
        </ThemedAntd>
      </ThemeModeProvider>
      {import.meta.env.DEV && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  );
}
