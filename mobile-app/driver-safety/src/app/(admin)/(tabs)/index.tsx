import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import { TextField } from '../../../components/ui/TextField';
import type { AdminDashboardData } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function AdminOverviewScreen() {
  const router = useRouter();
  const { session, fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [driverQuery, setDriverQuery] = useState('');
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const dash = await fleet.getDashboard();
      setData(dash);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fleet overview.');
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, [fleet]);

  useFocusEffect(
    useCallback(() => {
      void loadOverview();
      const unsub = fleet.subscribeLiveFleet(() => {
        void loadOverview();
      });
      return unsub;
    }, [loadOverview, fleet]),
  );

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadOverview()}>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: palette.textPrimary }]}>Fleet Overview</Text>
          <Text style={[styles.sub, { color: palette.textSecondary }]}>
            {session?.account.organizationName ? `${session.account.organizationName} • ` : ''}
            {session?.account.name ?? 'Fleet Manager'}
          </Text>
        </View>
        <StatusBadge
          label={data ? `Score ${data.fleetSafetyScore}` : 'Score —'}
          tone={!data ? 'neutral' : data.fleetSafetyScore >= 85 ? 'safe' : 'caution'}
        />
      </View>

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadOverview()} />
      ) : null}

      {initialLoading && !data ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>Loading fleet telemetry...</Text>
        </SurfaceCard>
      ) : null}

      <View style={styles.kpiGrid}>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Enrolled Drivers</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data ? data.enrolledDrivers : '—'}
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Active Trips</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data ? data.activeTripsCount : '—'}
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Fleet Score</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data ? data.fleetSafetyScore : '—'}
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Pending Alerts</Text>
          <Text
            style={[
              styles.kpiValue,
              {
                color:
                  (data?.priorityAlerts.length ?? 0) > 0
                    ? palette.statusCritical
                    : palette.textPrimary,
              },
            ]}
          >
            {data ? data.priorityAlerts.length : '—'}
          </Text>
        </SurfaceCard>
      </View>

      <SurfaceCard style={styles.card}>
        <TextField
          label="Quick Driver Lookup"
          value={driverQuery}
          onChangeText={setDriverQuery}
          placeholder="Search driver name or vehicle..."
        />
        <ActionButton
          label="Open Driver Directory"
          variant="secondary"
          onPress={() =>
            router.push({
              pathname: '/(admin)/(tabs)/manage',
              params: driverQuery.trim() ? { q: driverQuery.trim() } : undefined,
            })
          }
        />
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
            Priority Safety Alerts
          </Text>
          <Pressable onPress={() => router.push('/(admin)/(tabs)/alerts')}>
            <Text style={[styles.linkText, { color: palette.accentPrimary }]}>Triage Queue</Text>
          </Pressable>
        </View>

        {!data || data.priorityAlerts.length === 0 ? (
          <EmptyState
            icon="checkmark-circle-outline"
            title={data ? 'No Pending Critical Alerts' : 'Waiting for Fleet Data'}
            description={
              data
                ? 'All Safety Alerts have been triaged.'
                : 'Pull down or tap Retry above to connect to the fleet server.'
            }
          />
        ) : (
          data.priorityAlerts.slice(0, 5).map((alert) => (
            <Pressable
              key={alert.id}
              onPress={() => router.push(`/(admin)/alert/${alert.id}`)}
              style={[styles.alertRow, { borderTopColor: palette.borderHairline }]}
            >
              <View style={styles.alertMeta}>
                <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                  {alert.driverName} • {alert.title}
                </Text>
                <Text style={[styles.sub, { color: palette.textSecondary }]}>
                  {alert.vehicle} • {new Date(alert.timestamp).toLocaleTimeString()}
                </Text>
              </View>
              <View style={styles.alertRight}>
                <StatusBadge
                  label={alert.severity.toUpperCase()}
                  tone={alert.severity === 'critical' ? 'critical' : 'caution'}
                />
                <Ionicons name="chevron-forward" size={18} color={palette.textSecondary} />
              </View>
            </Pressable>
          ))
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
    gap: Spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.md,
  },
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  sub: {
    fontSize: Typography.bodySm,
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
  card: {
    gap: Spacing.md,
  },
  rowBetween: {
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
  alertRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    gap: Spacing.sm,
    minHeight: 54,
  },
  alertMeta: {
    flex: 1,
    gap: 2,
  },
  alertRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  rowTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
});
