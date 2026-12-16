import { NativeTabs } from 'expo-router/native-tabs';
import React from 'react';
import { BottomTabBarProvider } from '../../../components/ui/ScreenContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';

export default function DriverTabsLayout() {
  const { palette } = useCalmTheme();

  return (
    <BottomTabBarProvider>
      <NativeTabs
        backgroundColor={palette.bgSurface}
        indicatorColor={palette.bgElevated}
        iconColor={{ default: palette.textSecondary, selected: palette.accentPrimary }}
        labelStyle={{
          default: { color: palette.textSecondary },
          selected: { color: palette.accentPrimary },
        }}
      >
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="drive">
          <NativeTabs.Trigger.Label>Drive</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'car', selected: 'car.fill' }}
            md="directions_car"
          />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="history">
          <NativeTabs.Trigger.Label>History</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'clock', selected: 'clock.fill' }}
            md="history"
          />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="settings">
          <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'gearshape', selected: 'gearshape.fill' }}
            md="settings"
          />
        </NativeTabs.Trigger>
      </NativeTabs>
    </BottomTabBarProvider>
  );
}
