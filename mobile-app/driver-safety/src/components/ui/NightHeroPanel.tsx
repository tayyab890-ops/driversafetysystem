import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { NightHeroColors, Radii, Spacing } from '../../theme/tokens';

type HeroTone = 'night' | 'dusk';

interface NightHeroPanelProps {
  children: React.ReactNode;
  tone?: HeroTone;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  /** Edge-to-edge (auth/welcome) vs inset card */
  inset?: boolean;
}

/**
 * Cabin-night gradient panel matching marketing gl-band-night / gl-band-dusk.
 */
export function NightHeroPanel({
  children,
  tone = 'night',
  style,
  contentStyle,
  inset = true,
}: NightHeroPanelProps) {
  const colors = tone === 'dusk' ? NightHeroColors.dusk : NightHeroColors.night;

  return (
    <View style={[inset ? styles.insetShell : styles.edgeShell, style]}>
      <LinearGradient
        colors={[...colors]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.gradient, inset && styles.gradientInset]}
      >
        <View style={[styles.content, contentStyle]}>{children}</View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  insetShell: {
    borderRadius: Radii.lg,
    overflow: 'hidden',
  },
  edgeShell: {
    overflow: 'hidden',
  },
  gradient: {
    width: '100%',
  },
  gradientInset: {
    borderRadius: Radii.lg,
  },
  content: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
});
