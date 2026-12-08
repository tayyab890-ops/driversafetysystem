import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import { TextField } from '../../../components/ui/TextField';
import type { DriverSummary } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function AdminManageScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const { auth, fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [search, setSearch] = useState(params.q ?? '');
  const [drivers, setDrivers] = useState<DriverSummary[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadDrivers = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fleet.listDrivers({ page: 1, limit: 50, search });
      setDrivers(res.items);
    } finally {
      setRefreshing(false);
    }
  }, [fleet, search]);

  useFocusEffect(
    useCallback(() => {
      void loadDrivers();
    }, [loadDrivers]),
  );

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadDrivers()}>
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Manage Fleet</Text>
        <ActionButton
          label="Enroll Driver"
          onPress={() => router.push('/(admin)/enroll-driver')}
        />
      </View>

      <SurfaceCard style={styles.card}>
        <ActionButton
          label="Open Fleet Analytics (7d / 30d / 90d)"
          variant="secondary"
          onPress={() => router.push('/(admin)/analytics')}
        />
      </SurfaceCard>

      <TextField
        label="Driver Directory"
        value={search}
        onChangeText={setSearch}
        placeholder="Search by name, email, or vehicle"
      />

      {drivers.length === 0 ? (
        <SurfaceCard>
          <EmptyState
            icon="people-outline"
            title="No Drivers Found"
            description="Enroll a Driver or adjust your search query."
          />
        </SurfaceCard>
      ) : (
        drivers.map((driver) => (
          <Pressable key={driver.id} onPress={() => router.push(`/(admin)/driver/${driver.id}`)}>
            <SurfaceCard style={styles.driverCard}>
              <View style={styles.headerRow}>
                <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                  {driver.name}
                </Text>
                <StatusBadge
                  label={driver.isActive ? `Score ${driver.safetyScore}` : 'Suspended'}
                  tone={driver.isActive ? 'safe' : 'critical'}
                />
              </View>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>
                {driver.vehicle} • {driver.totalTrips} trips • {driver.totalAlerts} alerts
              </Text>
              <Text style={[styles.caption, { color: palette.textSecondary }]}>{driver.email}</Text>
            </SurfaceCard>
          </Pressable>
        ))
      )}

      <SurfaceCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Admin Account</Text>
        <ActionButton
          label="Sign Out"
          variant="secondary"
          onPress={() => void auth.signOut().then(() => router.replace('/(auth)/login'))}
        />
        <ActionButton
          label="Delete Account Permanently"
          variant="danger"
          onPress={() => router.push('/(admin)/delete-account')}
        />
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
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  card: {
    gap: Spacing.md,
  },
  driverCard: {
    gap: Spacing.xs + 2,
  },
  rowTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
    flex: 1,
  },
  sectionTitle: {
    fontSize: Typography.subtitle,
    fontWeight: '700',
  },
  sub: {
    fontSize: Typography.bodySm,
  },
  caption: {
    fontSize: Typography.caption,
  },
});
