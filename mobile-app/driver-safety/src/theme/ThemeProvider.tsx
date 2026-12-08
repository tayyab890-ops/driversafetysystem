import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import {
  DAY_PALETTE,
  DRIVE_OLED_PALETTE,
  NIGHT_PALETTE,
  type ThemePalette,
} from './tokens';

interface ThemeContextValue {
  palette: ThemePalette;
  isDark: boolean;
  reduceMotion: boolean;
  driveOledActive: boolean;
  setDriveOledActive: (active: boolean) => void;
  autoNightEnabled: boolean;
  setAutoNightEnabled: (enabled: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isDuskOrNightHour(): boolean {
  const hour = new Date().getHours();
  return hour >= 19 || hour < 6;
}

export function CalmThemeProvider({ children }: { children: React.ReactNode }) {
  const osScheme = useColorScheme();
  const [driveOledActive, setDriveOledActive] = useState(false);
  const [autoNightEnabled, setAutoNightEnabled] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  const palette = useMemo<ThemePalette>(() => {
    if (driveOledActive) return DRIVE_OLED_PALETTE;
    const useNight = osScheme === 'dark' || (autoNightEnabled && isDuskOrNightHour());
    return useNight ? NIGHT_PALETTE : DAY_PALETTE;
  }, [driveOledActive, osScheme, autoNightEnabled]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      palette,
      isDark: palette.mode !== 'day',
      reduceMotion,
      driveOledActive,
      setDriveOledActive,
      autoNightEnabled,
      setAutoNightEnabled,
    }),
    [palette, reduceMotion, driveOledActive, autoNightEnabled],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useCalmTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useCalmTheme must be used inside CalmThemeProvider');
  return ctx;
}
