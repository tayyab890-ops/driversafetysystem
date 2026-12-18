import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppModulesProvider, useAppModules } from '../modules/appContainer';
import { applyDefaultUiFonts, useAppFonts } from '../theme/fonts';
import { CalmThemeProvider, useCalmTheme } from '../theme/ThemeProvider';

void SplashScreen.preventAutoHideAsync();

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { hydrated } = useAppModules();
  const { palette, isDark } = useCalmTheme();

  useEffect(() => {
    if (fontsReady && hydrated) {
      applyDefaultUiFonts();
      void SplashScreen.hideAsync();
    }
  }, [fontsReady, hydrated]);

  if (!fontsReady || !hydrated) {
    return null;
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.bgCanvas },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(driver)" />
        <Stack.Screen name="(admin)" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const fontsReady = useAppFonts();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <CalmThemeProvider>
          <AppModulesProvider>
            <RootNavigator fontsReady={fontsReady} />
          </AppModulesProvider>
        </CalmThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
