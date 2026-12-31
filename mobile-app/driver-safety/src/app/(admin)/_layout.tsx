import { Redirect, Stack } from 'expo-router';
import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';

export default function AdminGroupLayout() {
  const { session, hydrated, fleet } = useAppModules();
  const { palette } = useCalmTheme();

  useEffect(() => {
    if (session?.account.role === 'admin') {
      void fleet.registerPushNotifications(Platform.OS).catch(() => {});
    }
  }, [session, fleet]);

  if (!hydrated) return null;
  if (!session) return <Redirect href="/(auth)/login" />;
  if (session.account.role !== 'admin') return <Redirect href="/(driver)/(tabs)" />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.bgCanvas },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="driver/[id]" options={{ presentation: 'card' }} />
      <Stack.Screen name="enroll-driver" options={{ presentation: 'modal' }} />
      <Stack.Screen name="vehicles" options={{ presentation: 'card' }} />
      <Stack.Screen name="dvr/index" options={{ presentation: 'card' }} />
      <Stack.Screen name="dvr/[id]" options={{ presentation: 'card' }} />
      <Stack.Screen name="profile" options={{ presentation: 'card' }} />
      <Stack.Screen name="about" options={{ presentation: 'card' }} />
      <Stack.Screen name="session/[id]" options={{ presentation: 'card' }} />
      <Stack.Screen name="alert/[id]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="analytics" options={{ presentation: 'card' }} />
      <Stack.Screen name="delete-account" options={{ presentation: 'card' }} />
    </Stack>
  );
}
