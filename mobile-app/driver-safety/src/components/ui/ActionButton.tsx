import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Radii, Spacing, TouchTargets, Typography } from '../../theme/tokens';

export type ActionVariant = 'primary' | 'secondary' | 'danger' | 'safe' | 'ghost';

interface ActionButtonProps {
  label: string;
  onPress: () => void;
  variant?: ActionVariant;
  disabled?: boolean;
  loading?: boolean;
  largeDrive?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  largeDrive = false,
  accessibilityHint,
  style,
}: ActionButtonProps) {
  const { palette } = useCalmTheme();

  const colors = (() => {
    switch (variant) {
      case 'primary':
        return { bg: palette.accentPrimary, fg: palette.accentText, border: palette.accentPrimary };
      case 'safe':
        return { bg: palette.statusSafe, fg: '#FFFFFF', border: palette.statusSafe };
      case 'danger':
        return { bg: palette.statusCritical, fg: '#FFFFFF', border: palette.statusCritical };
      case 'secondary':
        return { bg: palette.bgElevated, fg: palette.textPrimary, border: palette.borderHairline };
      case 'ghost':
        return { bg: 'transparent', fg: palette.textPrimary, border: 'transparent' };
    }
  })();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: largeDrive ? TouchTargets.driveMinHeight : TouchTargets.standardMinHeight,
          backgroundColor: colors.bg,
          borderColor: colors.border,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.fg} />
      ) : (
        <Text
          style={[
            styles.label,
            { color: colors.fg, fontSize: largeDrive ? Typography.subtitle : Typography.body },
          ]}
          maxFontSizeMultiplier={1.6}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  label: {
    fontFamily: Fonts.bodySemiBold,
    textAlign: 'center',
  },
});
