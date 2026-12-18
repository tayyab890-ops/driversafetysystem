import React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Radii, Spacing, TouchTargets, Typography } from '../../theme/tokens';

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
}

export function TextField({ label, error, style, ...rest }: TextFieldProps) {
  const { palette } = useCalmTheme();

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: palette.textPrimary }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={palette.textSecondary}
        accessibilityLabel={label}
        style={[
          styles.input,
          {
            backgroundColor: palette.bgCanvas,
            borderColor: error ? palette.statusCritical : palette.borderHairline,
            color: palette.textPrimary,
          },
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text style={[styles.error, { color: palette.statusCritical }]} maxFontSizeMultiplier={1.4}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.xs + 2,
  },
  label: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: Typography.bodySm,
  },
  input: {
    minHeight: TouchTargets.standardMinHeight,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontFamily: Fonts.body,
    fontSize: Typography.body,
  },
  error: {
    fontFamily: Fonts.bodyMedium,
    fontSize: Typography.caption,
  },
});
