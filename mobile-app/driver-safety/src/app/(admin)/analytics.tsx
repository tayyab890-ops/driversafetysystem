import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { SimpleTrendChart } from '../../components/ui/SimpleTrendChart';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import type { AnalyticsRange, FleetAnalyticsData } from '../../domain/types';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

export default function AdminAnalyticsScreen() {
  const router = useRouter();
  const { fleet, platform } = useAppModules();
  const { palette } = useCalmTheme();

  const [range, setRange] = useState<AnalyticsRange>('7d');
  const [data, setData] = useState<FleetAnalyticsData | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const res = await fleet.getAnalytics(range);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load fleet analytics.');
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, [fleet, range]);

  useFocusEffect(
    useCallback(() => {
      void loadAnalytics();
    }, [loadAnalytics]),
  );

  const handleShare = async () => {
    if (!data) return;
    setError('');
    setSharing(true);
    try {
      const text = [
        `DriveGuard AI Fleet Analytics (${data.range})`,
        `Fleet Safety Score: ${data.fleetSafetyScore}/100`,
        `Total Hours Monitored: ${data.totalHoursMonitored}`,
        `Critical Severity Ratio: ${data.criticalSeverityRatio}%`,
        `Total Trips: ${data.totalTrips}`,
        `Total Alerts: ${data.totalAlerts}`,
      ].join('\n');
      await platform.shareTextFile(`fleet-analytics-${data.range}.txt`, text, 'text/plain');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share analytics report.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadAnalytics()}>
      <View style={styles.headerRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
        <ActionButton
          label="Share Report"
          variant="secondary"
          loading={sharing}
          disabled={!data}
          onPress={() => void handleShare()}
        />
      </View>

      <Text style={[styles.title, { color: palette.textPrimary }]}>Fleet Analytics</Text>

      <SegmentedControl<AnalyticsRange>
        value={range}
        onChange={setRange}
        options={[
          { value: '7d', label: '7 Days' },
          { value: '30d', label: '30 Days' },
          { value: '90d', label: '90 Days' },
        ]}
      />

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadAnalytics()} />
      ) : null}

      {initialLoading && !data ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Loading analytics...</Text>
        </SurfaceCard>
      ) : null}

      <View style={styles.kpiGrid}>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Fleet Score</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data ? `${data.fleetSafetyScore}/100` : '—'}
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Monitored Hours</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data ? `${data.totalHoursMonitored}h` : '—'}
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Critical Ratio</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data ? `${data.criticalSeverityRatio}%` : '—'}
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Total Trips</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data ? data.totalTrips : '—'}
          </Text>
        </SurfaceCard>
      </View>

      <SurfaceCard>
        <SimpleTrendChart
          title="Fleet Safety Score Trend"
          variant="line"
          maxValue={100}
          data={(data?.scoreTrend ?? []).map((p) => ({ label: p.label, value: p.score }))}
        />
      </SurfaceCard>

      <SurfaceCard>
        <SimpleTrendChart
          title="Alerts by Category"
          variant="bar"
          data={(data?.categoryBreakdown ?? []).map((c) => ({ label: c.label, value: c.count }))}
        />
      </SurfaceCard>

      <SurfaceCard>
        <SimpleTrendChart
          title="Hourly Alert Frequency"
          variant="line"
          data={(data?.hourlyCurve ?? []).map((h) => ({ label: h.label, value: h.count }))}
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
});
