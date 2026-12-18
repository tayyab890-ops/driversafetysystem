import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Radii, Spacing, Typography } from '../../theme/tokens';

interface ErrorBannerProps {
  message: string;
  tone?: 'error' | 'warning' | 'success' | 'info';
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
}

export function ErrorBanner({
  message,
  tone = 'error',
  onRetry,
  retryLabel = 'Retry',
  onDismiss,
}: ErrorBannerProps) {
  const { palette } = useCalmTheme();

  const color =
    tone === 'error'
      ? palette.statusCritical
      : tone === 'warning'
        ? palette.statusCaution
        : tone === 'success'
          ? palette.statusSafe
          : palette.textPrimary;

  const icon: keyof typeof Ionicons.glyphMap =
    tone === 'error'
      ? 'alert-circle'
      : tone === 'warning'
        ? 'warning'
        : tone === 'success'
          ? 'checkmark-circle'
          : 'information-circle';

  return (
    <View
      style={[
        styles.banner,
        {
          borderColor: color,
          backgroundColor: palette.bgElevated,
        },
      ]}
      accessibilityRole="alert"
    >
      <Ionicons name={icon} size={20} color={color} style={styles.icon} />
      <Text style={[styles.text, { color: palette.textPrimary }]} maxFontSizeMultiplier={1.4}>
        {message}
      </Text>
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          style={[styles.actionBtn, { borderColor: color }]}
          accessibilityRole="button"
          accessibilityLabel={retryLabel}
        >
          <Text style={[styles.actionText, { color }]}>{retryLabel}</Text>
        </Pressable>
      ) : null}
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8} accessibilityRole="button" accessibilityLabel="Dismiss">
          <Ionicons name="close" size={18} color={palette.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderLeftWidth: 3,
  },
  icon: {
    marginTop: 1,
  },
  text: {
    flex: 1,
    fontFamily: Fonts.bodyMedium,
    fontSize: Typography.caption,
    lineHeight: 18,
  },
  actionBtn: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    borderWidth: 1,
  },
  actionText: {
    fontFamily: Fonts.bodyBold,
    fontSize: Typography.caption,
  },
});
