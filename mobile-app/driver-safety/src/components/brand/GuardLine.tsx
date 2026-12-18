import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';

interface GuardLineProps {
  mode?: 'divider' | 'progress' | 'loading';
  progress?: number;
}

export function GuardLine({ mode = 'divider', progress = 0 }: GuardLineProps) {
  const { palette, reduceMotion } = useCalmTheme();
  const travel = useRef(new Animated.Value(0)).current;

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
      <View style={[styles.track, { backgroundColor: palette.bgElevated }]} accessibilityRole="progressbar">
        <View style={[styles.fill, { width: `${amount * 100}%`, backgroundColor: palette.ink }]} />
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
              backgroundColor: palette.ink,
              transform: reduceMotion ? undefined : [{ translateX }],
              width: reduceMotion ? '100%' : 72,
            },
          ]}
        />
      </View>
    );
  }

  return <View style={[styles.divider, { backgroundColor: palette.ink }]} />;
}

const styles = StyleSheet.create({
  divider: {
    height: 3,
    width: 48,
  },
  track: {
    height: 4,
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: 4,
  },
  loader: {
    height: 4,
  },
});
