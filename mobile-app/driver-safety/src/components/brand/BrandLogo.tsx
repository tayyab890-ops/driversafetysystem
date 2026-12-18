import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';

const STACKED = {
  light: require('../../../assets/brand/stacked-black.png'),
  dark: require('../../../assets/brand/stacked-white.png'),
} as const;

const ICONS = {
  light: require('../../../assets/brand/icon-indigo.png'),
  dark: require('../../../assets/brand/icon-white.png'),
} as const;

const STACKED_RATIO = 875 / 1000;

interface BrandLogoProps {
  variant?: 'stacked' | 'icon';
  width?: number;
  /** Force light-on-dark mark (night hero panels while day theme is active). */
  onDarkSurface?: boolean;
}

export function BrandLogo({ variant = 'stacked', width = 168, onDarkSurface = false }: BrandLogoProps) {
  const { isDark } = useCalmTheme();
  const useDarkAsset = onDarkSurface || isDark;
  const source =
    variant === 'stacked'
      ? useDarkAsset
        ? STACKED.dark
        : STACKED.light
      : useDarkAsset
        ? ICONS.dark
        : ICONS.light;
  const height = variant === 'stacked' ? Math.round(width * STACKED_RATIO) : width;

  return (
    <Image
      source={source}
      accessibilityRole="image"
      accessibilityLabel="DriveGuard AI"
      resizeMode="contain"
      style={{ width, height }}
    />
  );
}

export function BrandWatermark({ size = 180 }: { size?: number }) {
  const { isDark } = useCalmTheme();
  return (
    <View pointerEvents="none" style={styles.watermark} accessibilityElementsHidden importantForAccessibility="no">
      <Image
        source={isDark ? ICONS.dark : ICONS.light}
        resizeMode="contain"
        style={{ width: size, height: size, opacity: 0.06 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  watermark: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
});
