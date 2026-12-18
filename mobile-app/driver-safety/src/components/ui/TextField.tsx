import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Radii, Spacing, TouchTargets, Typography } from '../../theme/tokens';

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
}

export function TextField({ label, error, style, onFocus, onBlur, ...rest }: TextFieldProps) {
  const { palette } = useCalmTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: palette.textPrimary }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={palette.textSecondary}
        accessibilityLabel={label}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            backgroundColor: palette.mode === 'day' ? 'rgba(255,255,255,0.92)' : palette.bgElevated,
            borderColor: error
              ? palette.statusCritical
              : focused
                ? 'rgba(79, 70, 229, 0.55)'
                : palette.borderHairline,
            color: palette.textPrimary,
            ...(focused && !error
              ? {
                  shadowColor: palette.accentPrimary,
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.2,
                  shadowRadius: 6,
                  elevation: 2,
                }
              : null),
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
