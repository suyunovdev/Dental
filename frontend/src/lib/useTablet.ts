import { Grid } from 'antd';

/**
 * Planshet va tor ekranlarni aniqlash (< 1200 px, 768x1024 va 1024x768 uchun).
 * MainLayout dagi `narrow = !screens.xl` chegarasi bilan mos.
 */
export function useTablet(): boolean {
  const screens = Grid.useBreakpoint();
  return screens.xl === false;
}
