import { theme as antdTheme, type MappingAlgorithm, type ThemeConfig } from 'antd';
import { DARK_SURFACE } from '@/lib/tone';

/**
 * Dental platformasi (F-2) — Ant Design 6 temasi va Sanjarning dizayn tokenlari
 * Arxitektura va dizayn talabi:
 * - docs/dizayn/tokenlar.md (T-12, PR #18)
 * - Mentor tavsiyasi: colorPrimaryHover uchun #115E59 (7.58:1) va colorPrimaryActive uchun #134E4A (9.48:1)
 *   (WCAG AA kamida 4.5:1 kontrast mezoniga to'liq mos kelish uchun)
 */
export const getClinicTheme = (isTablet = false): ThemeConfig => ({
  token: {
    // 2.1 Asosiy va semantik ranglar (medical teal brendi)
    colorPrimary: '#0F766E',
    colorPrimaryHover: '#115E59',
    colorPrimaryActive: '#134E4A',
    colorPrimaryBg: '#F0FDFA',
    colorSuccess: '#15803D',
    colorSuccessBg: '#F0FDF4',
    colorWarning: '#B45309',
    colorWarningBg: '#FFFBEB',
    colorError: '#DC2626',
    colorErrorBg: '#FEF2F2',
    colorInfo: '#0369A1',
    colorInfoBg: '#F0F9FF',

    // 2.2 Neytral ranglar (matn, chegara, fon)
    colorText: '#111827',
    colorTextSecondary: '#4B5563',
    colorTextTertiary: '#6B7280',
    colorTextDisabled: '#9CA3AF',
    colorBorder: '#D1D5DB',
    colorBorderSecondary: '#E5E7EB',
    colorBgLayout: '#F8FAFC',
    colorBgContainer: '#FFFFFF',
    colorBgElevated: '#FFFFFF',
    colorFillAlter: '#F9FAFB',

    // 2.3 Tipografiya, o'lcham va bo'shliqlar
    fontFamily:
      "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    fontSize: 14,
    fontSizeSM: 12,
    fontSizeLG: 16,
    fontSizeHeading1: 30,
    fontSizeHeading2: 24,
    fontSizeHeading3: 20,
    fontSizeHeading4: 16,

    borderRadius: 6,
    borderRadiusSM: 4,
    borderRadiusLG: 8,
    controlHeight: isTablet ? 40 : 32,
    controlHeightLG: 40,
    controlHeightSM: 24,
    wireframe: false,
  },
  components: {
    Layout: {
      siderBg: '#FFFFFF',
      headerBg: '#FFFFFF',
      bodyBg: '#F8FAFC',
    },
    Menu: {
      itemSelectedBg: '#F0FDFA',
      itemSelectedColor: '#0F766E',
    },
    Table: {
      headerBg: '#F9FAFB',
      headerColor: '#4B5563',
      borderColor: '#E5E7EB',
    },
    Card: {
      borderRadiusLG: 8,
    },
    Modal: {
      borderRadiusLG: 8,
      headerBg: '#FFFFFF',
    },
    Button: {
      borderRadius: 6,
      controlHeight: isTablet ? 40 : 32,
      fontWeight: 500,
    },
    Input: {
      borderRadius: 6,
      controlHeight: isTablet ? 40 : 32,
    },
    Select: {
      borderRadius: 6,
      controlHeight: isTablet ? 40 : 32,
    },
    Tag: {
      borderRadiusSM: 4,
    },
  },
});

/**
 * darkAlgorithm asosiy va semantik ranglarni yana to'qlashtiradi (#2CB5A5 → #289D8F), natijada
 * matn kontrasti yetmay qoladi. Shuning uchun tanlangan qiymatlar algoritmdan keyin qaytariladi.
 */
const keepSeedColors: MappingAlgorithm = (seed, map) => ({
  ...map!,
  colorPrimary: seed.colorPrimary,
  colorPrimaryText: seed.colorPrimary,
  colorSuccess: seed.colorSuccess,
  colorSuccessText: seed.colorSuccess,
  colorWarning: seed.colorWarning,
  colorWarningText: seed.colorWarning,
  colorError: seed.colorError,
  colorErrorText: seed.colorError,
  colorInfo: seed.colorInfo,
  colorInfoText: seed.colorInfo,
  colorLink: seed.colorInfo,
});

/**
 * Qorong'i rejim. Yorug' temaning o'lcham, shrift va radiuslari o'zgarmaydi, faqat ranglar almashadi.
 * Asosiy rang ochroq zumrad: u to'q fonda matn (havola, faol menyu) sifatida ham o'qilishi kerak,
 * shuning uchun asosiy tugmada oq emas, to'q yozuv turadi.
 */
export const getDarkClinicTheme = (isTablet = false): ThemeConfig => {
  const light = getClinicTheme(isTablet);
  const elevated = '#1A2529';
  const border = '#34444A';
  const borderSoft = '#243236';
  const selectedBg = '#12302E';
  const onAccent = '#04211E';

  return {
    algorithm: [antdTheme.darkAlgorithm, keepSeedColors],
    token: {
      ...light.token,
      colorPrimary: '#2CB5A5',
      colorPrimaryHover: '#4CCBBC',
      colorPrimaryActive: '#23978A',
      colorPrimaryBg: selectedBg,
      colorSuccess: '#4ADE80',
      colorSuccessBg: '#12291C',
      colorWarning: '#FBBF24',
      colorWarningBg: '#2C2410',
      colorError: '#F87171',
      colorErrorBg: '#301A1C',
      colorInfo: '#38BDF8',
      colorInfoBg: '#11293A',

      colorText: '#E6EDEC',
      colorTextSecondary: '#A9B7B8',
      colorTextTertiary: '#8C9C9E',
      colorTextDisabled: '#64757A',
      colorTextPlaceholder: '#8C9C9E',
      colorBorder: border,
      colorBorderSecondary: borderSoft,
      colorBgLayout: '#0B1214',
      colorBgContainer: DARK_SURFACE,
      colorBgElevated: elevated,
      colorBgSpotlight: '#2F3F45',
      colorFillAlter: '#172226',
    },
    components: {
      ...light.components,
      Layout: { siderBg: DARK_SURFACE, headerBg: DARK_SURFACE, bodyBg: '#0B1214' },
      Menu: { itemSelectedBg: selectedBg, itemSelectedColor: '#4CCBBC' },
      Table: { headerBg: '#172226', headerColor: '#A9B7B8', borderColor: borderSoft },
      Modal: { ...light.components?.Modal, headerBg: elevated },
      Button: { ...light.components?.Button, primaryColor: onAccent, dangerColor: '#2B0A0A' },
    },
  };
};
