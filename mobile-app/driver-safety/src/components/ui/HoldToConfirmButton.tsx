import React, { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Radii, TouchTargets, Typography } from '../../theme/tokens';

interface HoldToConfirmButtonProps {
  label: string;
  holdingLabel?: string;
  holdDurationMs?: number;
  onConfirm: () => void;
  disabled?: boolean;
}

export function HoldToConfirmButton({
  label,
  holdingLabel = 'Keep Holding to End...',
  holdDurationMs = 1500,
  onConfirm,
  disabled = false,
}: HoldToConfirmButtonProps) {
  const { palette, reduceMotion } = useCalmTheme();
  const [holding, setHolding] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  const cancelHold = () => {
    setHolding(false);
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    animRef.current?.stop();
    progress.setValue(0);
  };

  const startHold = () => {
    if (disabled) return;
    setHolding(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    if (!reduceMotion) {
      animRef.current = Animated.timing(progress, {
        toValue: 1,
        duration: holdDurationMs,
        useNativeDriver: false,
      });
      animRef.current.start();
    } else {
      progress.setValue(1);
    }

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      progress.setValue(0);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onConfirm();
    }, holdDurationMs);
  };

  const fillWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Press and hold for 1.5 seconds to confirm"
      disabled={disabled}
      onPressIn={startHold}
      onPressOut={cancelHold}
      style={[
        styles.container,
        {
          backgroundColor: palette.statusCriticalBg,
          borderColor: palette.statusCritical,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.fill,
          {
            backgroundColor: palette.statusCritical,
            width: fillWidth,
          },
        ]}
      />
      <View style={styles.content}>
        <Text
          style={[
            styles.label,
            { color: holding ? '#FFFFFF' : palette.statusCritical },
          ]}
        >
          {holding ? holdingLabel : label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: TouchTargets.driveMinHeight,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
  },
  content: {
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: Typography.subtitle,
    fontWeight: '700',
  },
});
