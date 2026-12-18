import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Radii, Spacing, Typography } from '../../theme/tokens';

export type BadgeTone = 'neutral' | 'safe' | 'caution' | 'critical' | 'accent';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const { palette } = useCalmTheme();
  const colors = (() => {
    switch (tone) {
      case 'safe':
        return { bg: palette.statusSafeBg, fg: palette.statusSafe };
      case 'caution':
        return { bg: palette.statusCautionBg, fg: palette.statusCaution };
      case 'critical':
        return { bg: palette.statusCriticalBg, fg: palette.statusCritical };
      case 'accent':
        return { bg: palette.mistWash, fg: palette.accentPrimary };
      default:
        return { bg: palette.bgElevated, fg: palette.textSecondary };
    }
  })();

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }]}>
      <Text style={[styles.text, { color: colors.fg }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 1,
    borderRadius: Radii.full,
  },
  text: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: Typography.caption,
  },
});
