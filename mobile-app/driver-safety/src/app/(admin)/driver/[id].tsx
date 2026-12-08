import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { SafetyScoreRing } from '../../../components/ui/SafetyScoreRing';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import type { DriverDetail } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function AdminDriverDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [driver, setDriver] = useState<DriverDetail | null>(null);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (!id) return;
    let active = true;
    void fleet
      .getDriverDetail(id)
      .then((detail) => {
        if (active) setDriver(detail);
      })
      .catch(() => {
        if (active) setDriver(null);
      });
    return () => {
      active = false;
    };
  }, [id, fleet]);

  const handleToggleStatus = async () => {
    if (!driver) return;
    setUpdating(true);
    try {
      const next = await fleet.toggleDriverStatus(driver.id);
      setDriver({ ...driver, isActive: next.isActive });
    } finally {
      setUpdating(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
      </View>

      {!driver ? (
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
            <SafetyScoreRing score={driver.safetyScore} />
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
            {driver.phone ? (
              <ActionButton
                label={`Call Driver (${driver.phone})`}
                onPress={() => void fleet.callDriver(driver.phone!)}
              />
            ) : null}
            <ActionButton
              label={driver.isActive ? 'Suspend Driver' : 'Activate Driver'}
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
