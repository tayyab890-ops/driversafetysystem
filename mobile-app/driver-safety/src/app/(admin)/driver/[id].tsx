import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { SafetyScoreRing } from '../../../components/ui/SafetyScoreRing';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import type { DriverDetail, FleetVehicle } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function AdminDriverDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [driver, setDriver] = useState<DriverDetail | null>(null);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');

  const loadDriver = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [detail, veh] = await Promise.all([
        fleet.getDriverDetail(id),
        fleet.listVehicles(true).catch(() => [] as FleetVehicle[]),
      ]);
      setDriver(detail);
      setVehicles(veh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load driver profile.');
    } finally {
      setLoading(false);
    }
  }, [id, fleet]);

  useFocusEffect(
    useCallback(() => {
      void loadDriver();
    }, [loadDriver]),
  );

  const handleToggleStatus = async () => {
    if (!driver) return;
    setUpdating(true);
    setError('');
    try {
      const next = await fleet.toggleDriverStatus(driver.id);
      setDriver({ ...driver, isActive: next.isActive });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update driver status.');
    } finally {
      setUpdating(false);
    }
  };

  const handleCallDriver = async (phone: string) => {
    setError('');
    try {
      await fleet.callDriver(phone);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open phone dialer.');
    }
  };

  const handleAssignVehicle = async (vehicleId: string | null) => {
    if (!driver) return;
    setUpdating(true);
    setError('');
    try {
      const res = await fleet.assignVehicle(driver.id, vehicleId);
      const label =
        vehicleId == null
          ? 'Unassigned'
          : vehicles.find((v) => v.id === vehicleId)?.label || vehicleId;
      setDriver({ ...driver, vehicle: label, vehicleId: res.vehicleId ?? undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assign vehicle.');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
      </View>

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadDriver()} />
      ) : null}

      {loading ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>Loading driver profile...</Text>
        </SurfaceCard>
      ) : !driver ? (
        <SurfaceCard>
          <EmptyState
            icon="person-outline"
            title="Driver Not Found"
            description="Could not load this Driver profile."
          />
        </SurfaceCard>
      ) : (
        <>
          <SurfaceCard style={styles.heroCard}>
            <SafetyScoreRing score={driver.totalTrips > 0 ? driver.safetyScore : null} />
            <Text style={[styles.title, { color: palette.textPrimary }]}>{driver.name}</Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              {driver.vehicle} • {driver.email}
            </Text>
            <StatusBadge
              label={driver.isActive ? 'Active' : 'Suspended'}
              tone={driver.isActive ? 'safe' : 'critical'}
            />
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              {driver.totalTrips} trips • {driver.totalHours} hrs • {driver.totalAlerts} alerts
            </Text>
          </SurfaceCard>

          <SurfaceCard style={styles.actionsCard}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Vehicle</Text>
            <View style={styles.vehicleList}>
              <Pressable
                onPress={() => void handleAssignVehicle(null)}
                style={[
                  styles.vehicleChip,
                  {
                    borderColor: !driver.vehicleId ? palette.accentPrimary : palette.borderHairline,
                  },
                ]}
              >
                <Text style={{ color: palette.textPrimary, fontSize: Typography.caption }}>Unassigned</Text>
              </Pressable>
              {vehicles.map((v) => (
                <Pressable
                  key={v.id}
                  onPress={() => void handleAssignVehicle(v.id)}
                  style={[
                    styles.vehicleChip,
                    {
                      borderColor:
                        driver.vehicleId === v.id ? palette.accentPrimary : palette.borderHairline,
                    },
                  ]}
                >
                  <Text style={{ color: palette.textPrimary, fontSize: Typography.caption }} numberOfLines={1}>
                    {v.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            {driver.phone ? (
              <ActionButton
                label={`Call (${driver.phone})`}
                onPress={() => void handleCallDriver(driver.phone!)}
              />
            ) : null}
            <ActionButton
              label={driver.isActive ? 'Suspend' : 'Activate'}
              variant={driver.isActive ? 'danger' : 'safe'}
              loading={updating}
              onPress={() => void handleToggleStatus()}
            />
          </SurfaceCard>

          <SurfaceCard style={styles.listCard}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Recent Trips</Text>
            {driver.recentTrips.length === 0 ? (
              <Text style={[styles.sub, { color: palette.textSecondary }]}>No trips logged yet.</Text>
            ) : (
              driver.recentTrips.map((t) => (
                <View key={t.id} style={[styles.rowItem, { borderTopColor: palette.borderHairline }]}>
                  <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                    {t.vehicle} • Score {t.safetyScore}/100
                  </Text>
                  <Text style={[styles.sub, { color: palette.textSecondary }]}>
                    {t.durationMinutes} min • {t.alertCount} alerts
                  </Text>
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
    textAlign: 'center',
  },
  actionsCard: {
    gap: Spacing.md,
  },
  vehicleList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  vehicleChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    maxWidth: '100%',
  },
  listCard: {
    gap: Spacing.md,
  },
  sectionTitle: {
    fontSize: Typography.subtitle,
    fontWeight: '700',
  },
  rowItem: {
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
});
