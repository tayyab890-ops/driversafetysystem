import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { NightHeroPanel } from '../../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import { TextField } from '../../../components/ui/TextField';
import type { Trip } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

type FleetSegment = 'active' | 'completed';

export default function AdminLiveFleetScreen() {
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [segment, setSegment] = useState<FleetSegment>('active');
  const [search, setSearch] = useState('');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadTrips = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const res = await fleet.listTrips({
        page: 1,
        limit: 40,
        lifecycleState: segment,
        search,
      });
      setTrips(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fleet trips.');
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, [fleet, segment, search]);

  useFocusEffect(
    useCallback(() => {
      void loadTrips();
      const unsub = fleet.subscribeLiveFleet(() => {
        void loadTrips();
      });
      return unsub;
    }, [loadTrips, fleet]),
  );

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadTrips()}>
      <NightHeroPanel tone="night">
        <Text style={styles.titleHero}>Live Fleet</Text>
      </NightHeroPanel>

      <SegmentedControl<FleetSegment>
        value={segment}
        onChange={setSegment}
        options={[
          { value: 'active', label: 'Active Now' },
          { value: 'completed', label: 'Completed' },
        ]}
      />

      <TextField
        label="Filter Trips"
        value={search}
        onChangeText={setSearch}
        placeholder="Driver name, vehicle, or Trip ID"
      />

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadTrips()} />
      ) : null}

      {initialLoading && trips.length === 0 ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>Loading trips...</Text>
        </SurfaceCard>
      ) : trips.length === 0 ? (
        <SurfaceCard>
          <EmptyState
            icon="car-outline"
            title={segment === 'active' ? 'No Active Trips' : 'No Completed Trips'}
            description={
              segment === 'active'
                ? 'Active Driver Trips appear here with real safety scores and states.'
                : 'Completed Trips will appear here once Drivers finish driving.'
            }
          />
        </SurfaceCard>
      ) : (
        trips.map((trip) => (
          <Pressable key={trip.id} onPress={() => router.push(`/(admin)/session/${trip.id}`)}>
            <SurfaceCard style={styles.tripCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                  {trip.driverName} • {trip.vehicle}
                </Text>
                <StatusBadge
                  label={`Score ${trip.safetyScore}`}
                  tone={
                    trip.safetyState === 'critical'
                      ? 'critical'
                      : trip.safetyState === 'warning' || trip.safetyState === 'caution'
                        ? 'caution'
                        : 'safe'
                  }
                />
              </View>
              <View style={styles.rowBetween}>
                <Text style={[styles.sub, { color: palette.textSecondary }]}>
                  {trip.durationMinutes} min • {trip.mileage.toFixed(1)} mi • {trip.alertCount} alerts
                </Text>
                <StatusBadge
                  label={trip.lifecycleState.toUpperCase()}
                  tone={trip.lifecycleState === 'completed' ? 'neutral' : 'accent'}
                />
              </View>
            </SurfaceCard>
          </Pressable>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  titleHero: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  tripCard: {
    gap: Spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  rowTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
    flex: 1,
  },
  sub: {
    fontSize: Typography.bodySm,
  },
});
