import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { SafetyScoreRing } from '../../../components/ui/SafetyScoreRing';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import type { Trip } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function AdminTripInspectorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [loading, setLoading] = useState(true);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadTrip = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const detail = await fleet.getTripDetail(id);
      setTrip(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load trip details.');
    } finally {
      setLoading(false);
    }
  }, [id, fleet]);

  useFocusEffect(
    useCallback(() => {
      void loadTrip();
    }, [loadTrip]),
  );

  const handleStopStuckTrip = async () => {
    if (!trip) return;
    setStopping(true);
    setError('');
    setSuccess('');
    try {
      const updated = await fleet.stopTrip(trip.id);
      setTrip(updated);
      setSuccess('Trip completed and closed on server.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to stop trip.');
    } finally {
      setStopping(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
      </View>

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadTrip()} />
      ) : null}

      {success ? (
        <ErrorBanner message={success} tone="success" onDismiss={() => setSuccess('')} />
      ) : null}

      {loading ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>Loading trip details...</Text>
        </SurfaceCard>
      ) : !trip ? (
        <SurfaceCard>
          <EmptyState
            icon="car-outline"
            title="Trip Not Found"
            description="Could not load this fleet Trip."
          />
        </SurfaceCard>
      ) : (
        <>
          <SurfaceCard style={styles.heroCard}>
            <SafetyScoreRing score={trip.safetyScore} />
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              {trip.driverName} • {trip.vehicle}
            </Text>
            <View style={styles.badgeRow}>
              <StatusBadge
                label={trip.lifecycleState.toUpperCase()}
                tone={trip.lifecycleState === 'completed' ? 'neutral' : 'accent'}
              />
              <StatusBadge
                label={trip.safetyState.toUpperCase()}
                tone={
                  trip.safetyState === 'critical'
                    ? 'critical'
                    : trip.safetyState === 'warning' || trip.safetyState === 'caution'
                      ? 'caution'
                      : 'safe'
                }
              />
            </View>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              Duration: {trip.durationMinutes} min • Mileage: {trip.mileage.toFixed(1)} mi •{' '}
              Alerts: {trip.alertCount} ({trip.criticalAlerts} critical)
            </Text>
          </SurfaceCard>

          {trip.lifecycleState !== 'completed' ? (
            <ActionButton
              label="End Stuck Trip"
              variant="danger"
              loading={stopping}
              onPress={() => void handleStopStuckTrip()}
            />
          ) : null}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.md,
  },
  heroCard: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  title: {
    fontSize: Typography.titleMd,
    fontWeight: '700',
    textAlign: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  sub: {
    fontSize: Typography.bodySm,
    textAlign: 'center',
    lineHeight: 20,
  },
});
