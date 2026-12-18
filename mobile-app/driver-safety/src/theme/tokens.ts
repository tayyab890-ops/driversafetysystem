export interface ThemePalette {
  mode: 'day' | 'night' | 'oled';
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  borderHairline: string;
  textPrimary: string;
  textSecondary: string;
  accentPrimary: string;
  accentText: string;
  ink: string;
  statusSafe: string;
  statusSafeBg: string;
  statusCaution: string;
  statusCautionBg: string;
  statusCritical: string;
  statusCriticalBg: string;
}

export const DAY_PALETTE: ThemePalette = {
  mode: 'day',
  bgCanvas: '#FFFFFF',
  bgSurface: '#FFFFFF',
  bgElevated: '#F4F4F5',
  borderHairline: '#000000',
  textPrimary: '#000000',
  textSecondary: '#3F3F46',
  accentPrimary: '#4F46E5',
  accentText: '#FFFFFF',
  ink: '#000000',
  statusSafe: '#137A4B',
  statusSafeBg: '#E6F5ED',
  statusCaution: '#B45309',
  statusCautionBg: '#FEF3C7',
  statusCritical: '#B91C1C',
  statusCriticalBg: '#FEE2E2',
};

export const NIGHT_PALETTE: ThemePalette = {
  mode: 'night',
  bgCanvas: '#0F172A',
  bgSurface: '#0F172A',
  bgElevated: '#1E293B',
  borderHairline: '#FFFFFF',
  textPrimary: '#FFFFFF',
  textSecondary: '#CBD5E1',
  accentPrimary: '#4F46E5',
  accentText: '#FFFFFF',
  ink: '#FFFFFF',
  statusSafe: '#34D399',
  statusSafeBg: '#052E1C',
  statusCaution: '#FBBF24',
  statusCautionBg: '#3B2A08',
  statusCritical: '#F87171',
  statusCriticalBg: '#3F1212',
};

export const DRIVE_OLED_PALETTE: ThemePalette = {
  mode: 'oled',
  bgCanvas: '#000000',
  bgSurface: '#000000',
  bgElevated: '#111111',
  borderHairline: '#FFFFFF',
  textPrimary: '#FFFFFF',
  textSecondary: '#D4D4D8',
  accentPrimary: '#4F46E5',
  accentText: '#FFFFFF',
  ink: '#FFFFFF',
  statusSafe: '#34D399',
  statusSafeBg: '#052E1C',
  statusCaution: '#FBBF24',
  statusCautionBg: '#3B2A08',
  statusCritical: '#F87171',
  statusCriticalBg: '#3F1212',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radii = {
  sm: 2,
  md: 2,
  lg: 2,
  full: 999,
} as const;

export const Fonts = {
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemiBold: 'InstrumentSans_600SemiBold',
  bodyBold: 'InstrumentSans_700Bold',
  heading: 'Outfit_600SemiBold',
  headingBold: 'Outfit_700Bold',
  headingExtraBold: 'Outfit_700Bold',
} as const;

export const Typography = {
  driveHero: 42,
  titleLg: 28,
  titleMd: 22,
  subtitle: 18,
  body: 16,
  bodySm: 14,
  caption: 13,
} as const;

export const Type = {
  body: { fontFamily: Fonts.body, fontSize: Typography.body } as const,
  bodySm: { fontFamily: Fonts.body, fontSize: Typography.bodySm } as const,
  bodyMedium: { fontFamily: Fonts.bodyMedium, fontSize: Typography.body } as const,
  caption: { fontFamily: Fonts.bodyMedium, fontSize: Typography.caption } as const,
  label: { fontFamily: Fonts.bodySemiBold, fontSize: Typography.bodySm } as const,
  subtitle: { fontFamily: Fonts.heading, fontSize: Typography.subtitle } as const,
  titleMd: { fontFamily: Fonts.headingBold, fontSize: Typography.titleMd } as const,
  titleLg: { fontFamily: Fonts.headingBold, fontSize: Typography.titleLg } as const,
  driveHero: { fontFamily: Fonts.headingExtraBold, fontSize: Typography.driveHero } as const,
} as const;

export const TouchTargets = {
  standardMinHeight: 48,
  driveMinHeight: 60,
} as const;
