import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Typography } from '../../theme/tokens';

interface SafetyScoreRingProps {
  score: number | null;
  size?: number;
  subtitle?: string;
}

export function SafetyScoreRing({ score, size = 148, subtitle = 'Safety Score' }: SafetyScoreRingProps) {
  const { palette } = useCalmTheme();
  const hasScore = score !== null && Number.isFinite(score);
  const clamped = hasScore ? Math.max(0, Math.min(100, Math.round(score))) : 0;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = hasScore ? circumference - (clamped / 100) * circumference : circumference;

  // Truthful semantic color: neutral grey when unavailable, never green when failing/low
  const color = !hasScore
    ? palette.textSecondary
    : clamped >= 85
      ? palette.statusSafe
      : clamped >= 70
        ? palette.accentPrimary
        : clamped >= 55
          ? palette.statusCaution
          : palette.statusCritical;

  return (
    <View
      style={[styles.container, { width: size, height: size }]}
      accessibilityRole="text"
      accessibilityLabel={hasScore ? `${subtitle}: ${clamped} out of 100` : `${subtitle}: unavailable`}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={palette.bgElevated}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          fill="none"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <View style={styles.center}>
        <Text
          style={[styles.score, { color: color === palette.accentPrimary ? palette.textPrimary : color }]}
          maxFontSizeMultiplier={1.4}
        >
          {hasScore ? clamped : '—'}
        </Text>
        <Text
          style={[styles.subtitle, { color: palette.textSecondary }]}
          maxFontSizeMultiplier={1.3}
        >
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  score: {
    fontSize: 36,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  subtitle: {
    fontSize: Typography.caption,
    fontWeight: '600',
    marginTop: 2,
  },
});
