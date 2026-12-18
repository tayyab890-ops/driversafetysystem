import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { NightHeroPanel } from '../../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import { TextField } from '../../../components/ui/TextField';
import type { SafetyAlert } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function AdminAlertsScreen() {
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [triageFilter, setTriageFilter] = useState<'pending' | 'cleared' | 'escalated' | 'all'>('pending');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'high' | 'medium'>('all');
  const [search, setSearch] = useState('');
  const [alerts, setAlerts] = useState<SafetyAlert[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const loadAlerts = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const res = await fleet.listAlerts({
        page: 1,
        limit: 50,
        triageStatus: triageFilter,
        severity: severityFilter,
      });
      setAlerts(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fleet safety alerts.');
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, [fleet, triageFilter, severityFilter]);

  useFocusEffect(
    useCallback(() => {
      void loadAlerts();
      const unsub = fleet.subscribeLiveFleet(() => {
        void loadAlerts();
      });
      return unsub;
    }, [loadAlerts, fleet]),
  );

  const visible = alerts.filter((a) => {
    const q = search.trim().toLowerCase();
    return (
      !q ||
      a.driverName.toLowerCase().includes(q) ||
      a.title.toLowerCase().includes(q) ||
      a.vehicle.toLowerCase().includes(q)
    );
  });

  const handleExportCsv = async () => {
    setError('');
    setExporting(true);
    try {
      await fleet.shareAlertsCsv(visible);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadAlerts()}>
      <NightHeroPanel tone="dusk" contentStyle={styles.headerRow}>
        <Text style={styles.titleHero}>Alert Triage</Text>
        <ActionButton
          label="Export CSV"
          variant="secondary"
          loading={exporting}
          disabled={visible.length === 0}
          onPress={() => void handleExportCsv()}
        />
      </NightHeroPanel>

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadAlerts()} />
      ) : null}

      <SurfaceCard style={styles.filterCard}>
        <TextField
          label="Search Alerts"
          value={search}
          onChangeText={setSearch}
          placeholder="Driver, vehicle, or alert title"
        />
        <SegmentedControl
          value={triageFilter}
          onChange={setTriageFilter}
          options={[
            { value: 'pending', label: 'Pending' },
            { value: 'escalated', label: 'Escalated' },
            { value: 'cleared', label: 'Cleared' },
            { value: 'all', label: 'All' },
          ]}
        />
        <SegmentedControl
          value={severityFilter}
          onChange={setSeverityFilter}
          options={[
            { value: 'all', label: 'Any' },
            { value: 'critical', label: 'Critical' },
            { value: 'high', label: 'High' },
            { value: 'medium', label: 'Medium' },
          ]}
        />
      </SurfaceCard>

      {initialLoading && alerts.length === 0 ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>Loading alerts...</Text>
        </SurfaceCard>
      ) : visible.length === 0 ? (
        <SurfaceCard>
          <EmptyState
            icon="shield-checkmark-outline"
            title="No Alerts in Queue"
            description="No Safety Alerts match the current triage filters."
          />
        </SurfaceCard>
      ) : (
        visible.map((alert) => (
          <Pressable key={alert.id} onPress={() => router.push(`/(admin)/alert/${alert.id}`)}>
            <SurfaceCard style={styles.rowCard}>
              <View style={styles.headerRow}>
                <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                  {alert.driverName} • {alert.title}
                </Text>
                <StatusBadge
                  label={alert.severity.toUpperCase()}
                  tone={alert.severity === 'critical' ? 'critical' : 'caution'}
                />
              </View>
              <Text style={[styles.caption, { color: palette.textSecondary }]}>
                {alert.category === 'weapon'
                  ? 'Weapon candidate — verify'
                  : alert.category === 'phone'
                    ? 'Phone object'
                    : alert.category}
              </Text>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>{alert.description}</Text>
              <View style={styles.headerRow}>
                <Text style={[styles.caption, { color: palette.textSecondary }]}>
                  {alert.vehicle} • {new Date(alert.timestamp).toLocaleTimeString()}
                </Text>
                <StatusBadge
                  label={alert.adminTriageStatus.toUpperCase()}
                  tone={
                    alert.adminTriageStatus === 'escalated'
                      ? 'critical'
                      : alert.adminTriageStatus === 'cleared'
                        ? 'safe'
                        : 'neutral'
                  }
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
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  titleHero: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
    color: '#FFFFFF',
    flex: 1,
  },
  filterCard: {
    gap: Spacing.md,
  },
  rowCard: {
    gap: Spacing.xs + 2,
  },
  rowTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
    flex: 1,
  },
  sub: {
    fontSize: Typography.bodySm,
  },
  caption: {
    fontSize: Typography.caption,
  },
});
