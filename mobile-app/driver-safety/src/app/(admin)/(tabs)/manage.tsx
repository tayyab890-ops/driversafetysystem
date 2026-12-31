import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { LegalLinks } from '../../../components/brand/LegalLinks';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { NightHeroPanel } from '../../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import { TextField } from '../../../components/ui/TextField';
import type { DriverSummary, PlanEntitlement } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Type, Typography } from '../../../theme/tokens';

export default function AdminManageScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const { auth, fleet, session, entitlement } = useAppModules();
  const { palette } = useCalmTheme();

  const [search, setSearch] = useState(params.q ?? '');
  const [drivers, setDrivers] = useState<DriverSummary[]>([]);
  const [plan, setPlan] = useState<PlanEntitlement | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');

  const loadDrivers = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const [res, nextPlan] = await Promise.all([
        fleet.listDrivers({ page: 1, limit: 50, search }),
        entitlement.getEntitlement().catch(() => null),
      ]);
      setDrivers(res.items);
      if (nextPlan) setPlan(nextPlan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load driver directory.');
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, [fleet, search, entitlement]);

  useFocusEffect(
    useCallback(() => {
      void loadDrivers();
    }, [loadDrivers]),
  );

  const handleSignOut = async () => {
    setSigningOut(true);
    setError('');
    try {
      await auth.signOut();
      router.replace('/(auth)/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign out failed.');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadDrivers()}>
      <NightHeroPanel tone="dusk" contentStyle={styles.headerRow}>
        <View style={[styles.headerText, { minWidth: 0, flex: 1 }]}>
          <Text style={styles.titleHero} numberOfLines={1}>
            Manage
          </Text>
          {session?.account.organizationName ? (
            <Text style={styles.captionHero} numberOfLines={1}>
              {session.account.organizationName}
            </Text>
          ) : null}
        </View>
        <ActionButton label="Add" onPress={() => router.push('/(admin)/enroll-driver')} />
      </NightHeroPanel>

      {plan ? (
        <SurfaceCard style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Plan & Seats</Text>
            <StatusBadge
              label={plan.tier === 'pro' ? 'Fleet Pro' : 'Fleet Free'}
              tone={plan.tier === 'pro' ? 'safe' : 'accent'}
            />
          </View>
          <Text style={[styles.caption, { color: palette.textSecondary }]} numberOfLines={1}>
            Seats {plan.driversUsed ?? drivers.length}/{plan.maxDrivers ?? 3}
          </Text>
        </SurfaceCard>
      ) : null}

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadDrivers()} />
      ) : null}

      <SurfaceCard style={styles.card}>
        <ActionButton
          label="Vehicles"
          variant="secondary"
          onPress={() => router.push('/(admin)/vehicles')}
        />
        <ActionButton
          label="DVR Monitoring"
          variant="secondary"
          onPress={() => router.push('/(admin)/dvr' as Href)}
        />
        <ActionButton
          label="Analytics"
          variant="secondary"
          onPress={() => router.push('/(admin)/analytics')}
        />
        <ActionButton
          label="Profile"
          variant="ghost"
          onPress={() => router.push('/(admin)/profile')}
        />
        <ActionButton
          label="About"
          variant="secondary"
          onPress={() => router.push('/(admin)/about' as Href)}
        />
        <LegalLinks />
      </SurfaceCard>

      <TextField
        label="Driver Directory"
        value={search}
        onChangeText={setSearch}
        placeholder="Search by name, email, or vehicle"
      />

      {initialLoading && drivers.length === 0 ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>Loading drivers...</Text>
        </SurfaceCard>
      ) : drivers.length === 0 ? (
        <SurfaceCard>
          <EmptyState
            icon="people-outline"
            title="No Drivers Found"
            description="Create a Driver account or adjust your search query."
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
              <Text style={[styles.sub, { color: palette.textSecondary }]} numberOfLines={1}>
                {driver.vehicle} · {driver.totalTrips} trips · {driver.totalAlerts} alerts
              </Text>
              <Text style={[styles.caption, { color: palette.textSecondary }]} numberOfLines={1}>
                {driver.email}
              </Text>
            </SurfaceCard>
          </Pressable>
        ))
      )}

      <SurfaceCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Admin Account</Text>
        <ActionButton
          label="Sign Out"
          variant="secondary"
          loading={signingOut}
          onPress={() => void handleSignOut()}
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
  headerText: {
    flex: 1,
    gap: 2,
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  title: {
    ...Type.titleLg,
  },
  titleHero: {
    ...Type.titleLg,
    color: '#FFFFFF',
  },
  captionHero: {
    fontSize: Typography.caption,
    color: 'rgba(255,255,255,0.72)',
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
    minWidth: 0,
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
