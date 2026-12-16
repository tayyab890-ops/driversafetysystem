import { NativeTabs } from 'expo-router/native-tabs';
import React, { useEffect, useState } from 'react';
import { BottomTabBarProvider } from '../../../components/ui/ScreenContainer';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';

export default function AdminTabsLayout() {
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();
  const [pendingAlerts, setPendingAlerts] = useState(0);

  useEffect(() => {
    const refreshBadge = () => {
      void fleet
        .listAlerts({ page: 1, limit: 1, triageStatus: 'pending' })
        .then((res) => setPendingAlerts(res.total))
        .catch(() => {});
    };
    refreshBadge();
    const unsub = fleet.subscribeLiveFleet(() => {
      refreshBadge();
    });
    return unsub;
  }, [fleet]);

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
          <NativeTabs.Trigger.Label>Overview</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'square.grid.2x2', selected: 'square.grid.2x2.fill' }}
            md="dashboard"
          />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="fleet">
          <NativeTabs.Trigger.Label>Live Fleet</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'car.2', selected: 'car.2.fill' }} md="local_shipping" />
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="alerts">
          <NativeTabs.Trigger.Label>Alerts</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf={{ default: 'bell', selected: 'bell.fill' }} md="notifications" />
          {pendingAlerts > 0 ? (
            <NativeTabs.Trigger.Badge>{String(pendingAlerts)}</NativeTabs.Trigger.Badge>
          ) : null}
        </NativeTabs.Trigger>

        <NativeTabs.Trigger name="manage">
          <NativeTabs.Trigger.Label>Manage</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon
            sf={{ default: 'person.2', selected: 'person.2.fill' }}
            md="group"
          />
        </NativeTabs.Trigger>
      </NativeTabs>
    </BottomTabBarProvider>
  );
}
