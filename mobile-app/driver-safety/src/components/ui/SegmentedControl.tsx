import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Radii, Spacing, TouchTargets, Typography } from '../../theme/tokens';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  const { palette } = useCalmTheme();

  return (
    <View
      style={[
        styles.track,
        { backgroundColor: palette.bgElevated, borderColor: palette.borderHairline },
      ]}
      accessibilityRole="tablist"
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(opt.value)}
            style={[
              styles.tab,
              selected && {
                backgroundColor: palette.bgSurface,
                borderColor: palette.borderHairline,
                borderWidth: 1,
              },
            ]}
          >
            <Text
              style={[
                styles.label,
                {
                  color: selected ? palette.textPrimary : palette.textSecondary,
                  fontWeight: selected ? '600' : '500',
                },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.35}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: 3,
    gap: 3,
  },
  tab: {
    flex: 1,
    minHeight: TouchTargets.standardMinHeight - 8,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  label: {
    fontSize: Typography.bodySm,
  },
});
