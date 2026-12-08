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
  statusSafe: string;
  statusSafeBg: string;
  statusCaution: string;
  statusCautionBg: string;
  statusCritical: string;
  statusCriticalBg: string;
}

export const DAY_PALETTE: ThemePalette = {
  mode: 'day',
  bgCanvas: '#F6F7F8',
  bgSurface: '#FFFFFF',
  bgElevated: '#EEF1F4',
  borderHairline: '#DCE1E7',
  textPrimary: '#11161B',
  textSecondary: '#525E6B',
  accentPrimary: '#1D63B8',
  accentText: '#FFFFFF',
  statusSafe: '#137A4B',
  statusSafeBg: '#E6F5ED',
  statusCaution: '#B45309',
  statusCautionBg: '#FEF3C7',
  statusCritical: '#B91C1C',
  statusCriticalBg: '#FEE2E2',
};

export const NIGHT_PALETTE: ThemePalette = {
  mode: 'night',
  bgCanvas: '#0F1419',
  bgSurface: '#171E26',
  bgElevated: '#1F2933',
  borderHairline: '#28333F',
  textPrimary: '#F2F5F7',
  textSecondary: '#9BA7B4',
  accentPrimary: '#4C9AFF',
  accentText: '#0A1016',
  statusSafe: '#34D399',
  statusSafeBg: '#0D2E22',
  statusCaution: '#FBBF24',
  statusCautionBg: '#33240B',
  statusCritical: '#F87171',
  statusCriticalBg: '#3B1518',
};

export const DRIVE_OLED_PALETTE: ThemePalette = {
  mode: 'oled',
  bgCanvas: '#000000',
  bgSurface: '#0D1117',
  bgElevated: '#161B22',
  borderHairline: '#21262D',
  textPrimary: '#FFFFFF',
  textSecondary: '#B0BAC5',
  accentPrimary: '#4C9AFF',
  accentText: '#000000',
  statusSafe: '#22C55E',
  statusSafeBg: '#072212',
  statusCaution: '#F59E0B',
  statusCautionBg: '#2B1B04',
  statusCritical: '#EF4444',
  statusCriticalBg: '#360B0E',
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
  sm: 8,
  md: 12,
  lg: 16,
  full: 999,
} as const;

/** Minimum 12pt typography floor across the entire app (no 9px-11px micro-slop). */
export const Typography = {
  driveHero: 42,
  titleLg: 26,
  titleMd: 20,
  subtitle: 17,
  body: 16,
  bodySm: 14,
  caption: 12,
} as const;

export const TouchTargets = {
  standardMinHeight: 48,
  driveMinHeight: 60,
} as const;
