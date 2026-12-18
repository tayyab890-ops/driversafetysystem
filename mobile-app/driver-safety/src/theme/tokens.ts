export interface ThemePalette {
  mode: 'day' | 'night' | 'oled';
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  borderHairline: string;
  textPrimary: string;
  textSecondary: string;
  accentPrimary: string;
  accentDeep: string;
  accentText: string;
  ink: string;
  mistWash: string;
  statusSafe: string;
  statusSafeBg: string;
  statusCaution: string;
  statusCautionBg: string;
  statusCritical: string;
  statusCriticalBg: string;
}

/** Cabin-night marketing language — soft surfaces, indigo instrument light. */
export const DAY_PALETTE: ThemePalette = {
  mode: 'day',
  bgCanvas: '#FFFFFF',
  bgSurface: '#FFFFFF',
  bgElevated: '#F4F4F8',
  borderHairline: 'rgba(15, 23, 42, 0.10)',
  textPrimary: '#0B1020',
  textSecondary: 'rgba(15, 23, 42, 0.58)',
  accentPrimary: '#4F46E5',
  accentDeep: '#312E81',
  accentText: '#FFFFFF',
  ink: '#0B1020',
  mistWash: 'rgba(79, 70, 229, 0.08)',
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
  bgSurface: '#111827',
  bgElevated: '#1E293B',
  borderHairline: 'rgba(255, 255, 255, 0.14)',
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(226, 232, 240, 0.72)',
  accentPrimary: '#4F46E5',
  accentDeep: '#312E81',
  accentText: '#FFFFFF',
  ink: '#FFFFFF',
  mistWash: 'rgba(79, 70, 229, 0.18)',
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
  borderHairline: 'rgba(255, 255, 255, 0.16)',
  textPrimary: '#FFFFFF',
  textSecondary: 'rgba(212, 212, 216, 0.78)',
  accentPrimary: '#4F46E5',
  accentDeep: '#312E81',
  accentText: '#FFFFFF',
  ink: '#FFFFFF',
  mistWash: 'rgba(79, 70, 229, 0.22)',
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

/** Soft marketing radii — no sharp 2px boxes */
export const Radii = {
  sm: 10,
  md: 14,
  lg: 20,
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

/** Soft day card shadow (iOS/Android StyleSheet) */
export const SurfaceShadow = {
  day: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 3,
  },
  night: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 22,
    elevation: 4,
  },
} as const;

/** Night hero gradient stops — matches marketing gl-band-night */
export const NightHeroColors = {
  night: ['#000000', '#0F172A', '#4F46E5'] as const,
  dusk: ['#020617', '#0F172A', '#1E1B4B'] as const,
};
