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
import type { SafetyAlert, Trip } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function DriverTripDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { syncQueue, platform } = useAppModules();
  const { palette } = useCalmTheme();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [alerts, setAlerts] = useState<SafetyAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');

  const loadTrip = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [foundTrip, tripAlerts] = await Promise.all([
        syncQueue.getTripByClientUuid(id),
        syncQueue.getAlertsForTrip(id),
      ]);
      if (foundTrip) {
        setTrip(foundTrip);
        setAlerts(tripAlerts);
        return;
      }
      const res = await syncQueue.listTrips(1, 50);
      const match = res.items.find((t) => t.id === id || t.clientUuid === id) ?? null;
      setTrip(match);
      if (match) {
        const fetchedAlerts = await syncQueue.getAlertsForTrip(match.id);
        setAlerts(fetchedAlerts);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load trip details.');
    } finally {
      setLoading(false);
    }
  }, [id, syncQueue]);

  useFocusEffect(
    useCallback(() => {
      void loadTrip();
    }, [loadTrip]),
  );

  const handleShareTrip = async () => {
    if (!trip) return;
    setSharing(true);
    setError('');
    try {
      const summary = [
        `DriveGuard AI Trip Summary (${trip.id})`,
        `Vehicle: ${trip.vehicle}`,
        `Safety Score: ${trip.safetyScore}/100`,
        `Duration: ${trip.durationMinutes} min`,
        `Mileage: ${trip.mileage.toFixed(1)} mi`,
        `Alerts: ${trip.alertCount} (${trip.criticalAlerts} critical)`,
      ].join('\n');
      await platform.shareTextFile(`trip-${trip.id}.txt`, summary, 'text/plain');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share trip summary.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
        {trip ? (
          <ActionButton
            label="Share"
            variant="secondary"
            loading={sharing}
            onPress={() => void handleShareTrip()}
          />
        ) : null}
      </View>

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadTrip()} />
      ) : null}

      {loading ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>Loading trip summary...</Text>
        </SurfaceCard>
      ) : !trip ? (
        <SurfaceCard>
          <EmptyState
            icon="car-outline"
            title="Trip Not Found"
            description="This Trip could not be located locally or on the server."
          />
        </SurfaceCard>
      ) : (
        <>
          <SurfaceCard style={styles.heroCard}>
            <SafetyScoreRing score={trip.safetyScore} />
            <Text style={[styles.title, { color: palette.textPrimary }]}>{trip.vehicle}</Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              {trip.durationMinutes} min • {trip.mileage.toFixed(1)} mi • {trip.lifecycleState.toUpperCase()}
            </Text>
          </SurfaceCard>

          <SurfaceCard style={styles.listCard}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Trip Safety Alerts ({alerts.length})
            </Text>
            {alerts.length === 0 ? (
              <Text style={[styles.sub, { color: palette.textSecondary }]}>
                No Safety Alerts recorded on this Trip.
              </Text>
            ) : (
              alerts.map((alert) => (
                <View
                  key={alert.clientUuid}
                  style={[styles.alertRow, { borderTopColor: palette.borderHairline }]}
                >
                  <View style={styles.alertInfo}>
                    <Text style={[styles.alertTitle, { color: palette.textPrimary }]}>
                      {alert.title}
                    </Text>
                    <Text style={[styles.sub, { color: palette.textSecondary }]}>
                      {new Date(alert.timestamp).toLocaleTimeString()} • {alert.description}
                    </Text>
                  </View>
                  <StatusBadge
                    label={alert.severity.toUpperCase()}
                    tone={alert.severity === 'critical' ? 'critical' : 'caution'}
                  />
                </View>
              ))
            )}
          </SurfaceCard>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  },
  sub: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  listCard: {
    gap: Spacing.md,
  },
  sectionTitle: {
    fontSize: Typography.subtitle,
    fontWeight: '700',
  },
  alertRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
  },
  alertInfo: {
    flex: 1,
    gap: 2,
  },
  alertTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
});
