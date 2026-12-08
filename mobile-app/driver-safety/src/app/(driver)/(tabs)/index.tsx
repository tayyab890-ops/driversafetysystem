import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SafetyScoreRing } from '../../../components/ui/SafetyScoreRing';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import type { DriverDashboardData, PlanEntitlement } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import type { SyncState } from '../../../modules/syncQueue';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function DriverHomeScreen() {
  const router = useRouter();
  const { session, syncQueue, entitlement } = useAppModules();
  const { palette } = useCalmTheme();

  const [dashboard, setDashboard] = useState<DriverDashboardData | null>(null);
  const [plan, setPlan] = useState<PlanEntitlement | null>(null);
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    setRefreshing(true);
    try {
      const [dash, ent, sync] = await Promise.all([
        syncQueue.getDashboardData(),
        entitlement.getEntitlement(),
        syncQueue.getSyncState(),
      ]);
      setDashboard(dash);
      setPlan(ent);
      setSyncState(sync);
    } finally {
      setRefreshing(false);
    }
  }, [syncQueue, entitlement]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const handleManualSync = async () => {
    await syncQueue.flushNow().catch(() => {});
    await loadData();
  };

  const pendingCount = (syncState?.pendingTrips ?? 0) + (syncState?.pendingOutboxOps ?? 0);

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadData()}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={[styles.greeting, { color: palette.textPrimary }]}>
            {session?.account.name ?? 'Driver'}
          </Text>
          <Text style={[styles.vehicleSub, { color: palette.textSecondary }]}>
            {session?.account.vehicleId ? `Vehicle: ${session.account.vehicleId}` : 'No vehicle assigned'}
          </Text>
        </View>
        {plan ? (
          <StatusBadge
            label={plan.tier === 'pro' ? 'Fleet Pro' : `Free ${plan.freeTripsUsed}/${plan.freeTripsLimit}`}
            tone={plan.tier === 'pro' ? 'safe' : 'accent'}
          />
        ) : null}
      </View>

      {pendingCount > 0 ? (
        <SurfaceCard style={[styles.syncBanner, { borderColor: palette.statusCaution }]}>
          <View style={styles.syncRow}>
            <View style={styles.syncTextWrap}>
              <Text style={[styles.syncTitle, { color: palette.textPrimary }]}>
                {pendingCount} offline item{pendingCount > 1 ? 's' : ''} queued
              </Text>
              <Text style={[styles.syncSub, { color: palette.textSecondary }]}>
                Will sync automatically when connected.
              </Text>
            </View>
            <ActionButton label="Sync Now" variant="secondary" onPress={() => void handleManualSync()} />
          </View>
        </SurfaceCard>
      ) : null}

      <SurfaceCard style={styles.scoreCard}>
        <SafetyScoreRing score={dashboard?.safetyScore ?? 100} />
        <Text style={[styles.scoreCaption, { color: palette.textSecondary }]}>
          {dashboard?.hasTrips
            ? 'Based on your recent monitored Trips.'
            : 'Complete your first Trip to establish a personal Safety Score.'}
        </Text>
        <ActionButton
          label="Start Drive"
          largeDrive
          onPress={() => router.push('/(driver)/(tabs)/drive')}
          style={styles.startCta}
        />
      </SurfaceCard>

      <View style={styles.kpiGrid}>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Drive Time Today</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {dashboard?.driveMinutesToday ?? 0} min
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Trips Logged</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {dashboard?.totalTripsToday ?? 0}
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Mileage</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {(dashboard?.milesToday ?? 0).toFixed(1)} mi
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Safety Alerts</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {dashboard?.alertsToday ?? 0}
          </Text>
        </SurfaceCard>
      </View>

      <SurfaceCard style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Last Trip</Text>
          {dashboard?.lastTrip ? (
            <StatusBadge
              label={`Score ${dashboard.lastTrip.safetyScore}`}
              tone={dashboard.lastTrip.safetyScore >= 85 ? 'safe' : 'caution'}
            />
          ) : null}
        </View>
        {dashboard?.lastTrip ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/(driver)/session/${dashboard.lastTrip!.clientUuid}`)}
            style={styles.lastTripRow}
          >
            <View style={styles.lastTripMeta}>
              <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                {dashboard.lastTrip.vehicle} • {dashboard.lastTrip.durationMinutes} min
              </Text>
              <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                {dashboard.lastTrip.alertCount} alert{dashboard.lastTrip.alertCount === 1 ? '' : 's'} •{' '}
                {dashboard.lastTrip.mileage.toFixed(1)} mi
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={palette.textSecondary} />
          </Pressable>
        ) : (
          <EmptyState
            icon="car-outline"
            title="No Trips Yet"
            description="Tap Start Drive above when parked and ready to monitor your trip."
          />
        )}
      </SurfaceCard>

      <SurfaceCard style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Recent Safety Alerts</Text>
          <Pressable onPress={() => router.push('/(driver)/(tabs)/history')}>
            <Text style={[styles.linkText, { color: palette.accentPrimary }]}>View All</Text>
          </Pressable>
        </View>

        {dashboard?.recentAlerts.length ? (
          dashboard.recentAlerts.map((alert) => (
            <Pressable
              key={alert.clientUuid}
              accessibilityRole="button"
              onPress={() => router.push(`/(driver)/alert/${alert.id}`)}
              style={[styles.alertRow, { borderTopColor: palette.borderHairline }]}
            >
              <View style={styles.alertMeta}>
                <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>{alert.title}</Text>
                <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                  {alert.driverAcknowledgedAt ? 'Acknowledged' : 'Needs acknowledgement'}
                </Text>
              </View>
              <StatusBadge
                label={alert.severity.toUpperCase()}
                tone={alert.severity === 'critical' ? 'critical' : alert.severity === 'high' ? 'caution' : 'neutral'}
              />
            </Pressable>
          ))
        ) : (
          <EmptyState
            icon="shield-checkmark-outline"
            title="All Clear"
            description="No recent Safety Alerts recorded."
          />
        )}
      </SurfaceCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerText: {
    gap: 2,
  },
  greeting: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  vehicleSub: {
    fontSize: Typography.bodySm,
  },
  syncBanner: {
    padding: Spacing.md,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  syncTextWrap: {
    flex: 1,
    gap: 2,
  },
  syncTitle: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
  },
  syncSub: {
    fontSize: Typography.caption,
  },
  scoreCard: {
    alignItems: 'center',
    gap: Spacing.md,
  },
  scoreCaption: {
    fontSize: Typography.bodySm,
    textAlign: 'center',
  },
  startCta: {
    alignSelf: 'stretch',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  kpiCell: {
    width: '47.5%',
    gap: Spacing.xs,
  },
  kpiLabel: {
    fontSize: Typography.caption,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: Typography.titleMd,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sectionCard: {
    gap: Spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: Typography.subtitle,
    fontWeight: '700',
  },
  linkText: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
  },
  lastTripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  lastTripMeta: {
    gap: 2,
    flex: 1,
  },
  rowTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: Typography.bodySm,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    minHeight: 52,
  },
  alertMeta: {
    flex: 1,
    gap: 2,
    paddingRight: Spacing.sm,
  },
});
