import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Radii, Spacing, SurfaceShadow } from '../../theme/tokens';

interface SurfaceCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
  padding?: number;
}

export function SurfaceCard({
  children,
  style,
  elevated = false,
  padding = Spacing.lg,
}: SurfaceCardProps) {
  const { palette } = useCalmTheme();
  const isDay = palette.mode === 'day';

  return (
    <View
      style={[
        styles.card,
        isDay ? SurfaceShadow.day : SurfaceShadow.night,
        {
          backgroundColor: elevated ? palette.bgElevated : palette.bgSurface,
          borderColor: palette.borderHairline,
          padding,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: Radii.lg,
  },
});
