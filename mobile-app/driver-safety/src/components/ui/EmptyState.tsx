import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Spacing, Typography } from '../../theme/tokens';
import { BrandLogo } from '../brand/BrandLogo';
import { ActionButton } from './ActionButton';

interface EmptyStateProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = 'checkmark-circle-outline',
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const { palette } = useCalmTheme();
  return (
    <View style={styles.container}>
      <View style={styles.mark} accessibilityElementsHidden importantForAccessibility="no">
        <BrandLogo variant="icon" width={56} />
      </View>
      <Ionicons name={icon} size={36} color={palette.textSecondary} />
      <Text style={[styles.title, { color: palette.textPrimary }]}>{title}</Text>
      <Text style={[styles.desc, { color: palette.textSecondary }]}>{description}</Text>
      {actionLabel && onAction ? (
        <ActionButton label={actionLabel} onPress={onAction} variant="secondary" style={styles.btn} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  mark: {
    opacity: 0.06,
  },
  title: {
    fontFamily: Fonts.heading,
    fontSize: Typography.subtitle,
    textAlign: 'center',
  },
  desc: {
    fontFamily: Fonts.body,
    fontSize: Typography.bodySm,
    textAlign: 'center',
    lineHeight: 20,
  },
  btn: {
    marginTop: Spacing.sm,
  },
});
