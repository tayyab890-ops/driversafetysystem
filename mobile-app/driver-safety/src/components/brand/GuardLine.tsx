import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Radii } from '../../theme/tokens';

interface GuardLineProps {
  mode?: 'divider' | 'progress' | 'loading';
  progress?: number;
  /** Prefer indigo instrument accent for marketing-aligned dividers */
  tone?: 'ink' | 'accent';
}

export function GuardLine({ mode = 'divider', progress = 0, tone = 'accent' }: GuardLineProps) {
  const { palette, reduceMotion } = useCalmTheme();
  const travel = useRef(new Animated.Value(0)).current;
  const stroke = tone === 'accent' ? palette.accentPrimary : palette.ink;

  useEffect(() => {
    if (mode !== 'loading' || reduceMotion) return;
    const loop = Animated.loop(
      Animated.timing(travel, {
        toValue: 1,
        duration: 900,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [mode, reduceMotion, travel]);

  if (mode === 'progress') {
    const amount = Math.max(0, Math.min(1, progress));
    return (
      <View
        style={[styles.track, { backgroundColor: palette.bgElevated }]}
        accessibilityRole="progressbar"
      >
        <View
          style={[
            styles.fill,
            { width: `${amount * 100}%`, backgroundColor: stroke, borderRadius: Radii.full },
          ]}
        />
      </View>
    );
  }

  if (mode === 'loading') {
    const translateX = travel.interpolate({
      inputRange: [0, 1],
      outputRange: [-80, 180],
    });
    return (
      <View style={[styles.track, { backgroundColor: palette.bgElevated }]} accessibilityLabel="Loading">
        <Animated.View
          style={[
            styles.loader,
            {
              backgroundColor: stroke,
              borderRadius: Radii.full,
              transform: reduceMotion ? undefined : [{ translateX }],
              width: reduceMotion ? '100%' : 72,
            },
          ]}
        />
      </View>
    );
  }

  return (
    <View style={styles.dividerRow} accessibilityElementsHidden importantForAccessibility="no">
      <View style={[styles.divider, { backgroundColor: stroke }]} />
      <View style={[styles.dot, { backgroundColor: stroke }]} />
      <View style={[styles.tail, { backgroundColor: stroke }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  divider: {
    height: 6,
    width: 48,
    borderRadius: Radii.full,
  },
  dot: {
    height: 6,
    width: 6,
    borderRadius: Radii.full,
  },
  tail: {
    height: 2,
    width: 64,
    borderRadius: Radii.full,
    opacity: 0.4,
  },
  track: {
    height: 4,
    width: '100%',
    overflow: 'hidden',
    borderRadius: Radii.full,
  },
  fill: {
    height: 4,
  },
  loader: {
    height: 4,
  },
});
