import { Stack } from 'expo-router';
import React from 'react';
import { useCalmTheme } from '../../theme/ThemeProvider';

export default function OnboardingLayout() {
  const { palette } = useCalmTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.bgCanvas },
      }}
    />
  );
}
