import { Redirect, Stack } from 'expo-router';
import React from 'react';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';

export default function DriverGroupLayout() {
  const { session, hydrated } = useAppModules();
  const { palette } = useCalmTheme();

  if (!hydrated) return null;
  if (!session) return <Redirect href="/(auth)/login" />;
  if (session.account.role !== 'driver') return <Redirect href="/(admin)/(tabs)" />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.bgCanvas },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="session/[id]" options={{ presentation: 'card' }} />
      <Stack.Screen name="alert/[id]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="profile" options={{ presentation: 'card' }} />
      <Stack.Screen name="about" options={{ presentation: 'card' }} />
      <Stack.Screen name="delete-account" options={{ presentation: 'card' }} />
    </Stack>
  );
}
