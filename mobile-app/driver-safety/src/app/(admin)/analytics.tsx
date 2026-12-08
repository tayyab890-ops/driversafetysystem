import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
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
  const [refreshing, setRefreshing] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fleet.getAnalytics(range);
      setData(res);
    } finally {
      setRefreshing(false);
    }
  }, [fleet, range]);

  useEffect(() => {
    let active = true;
    void fleet
      .getAnalytics(range)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fleet, range]);

  const handleShare = async () => {
    if (!data) return;
    const text = [
      `DriveGuard AI Fleet Analytics (${data.range})`,
      `Fleet Safety Score: ${data.fleetSafetyScore}/100`,
      `Total Hours Monitored: ${data.totalHoursMonitored}`,
      `Critical Severity Ratio: ${data.criticalSeverityRatio}%`,
      `Total Trips: ${data.totalTrips}`,
      `Total Alerts: ${data.totalAlerts}`,
    ].join('\n');
    await platform.shareTextFile(`fleet-analytics-${data.range}.txt`, text, 'text/plain');
  };

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadAnalytics()}>
      <View style={styles.headerRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
        <ActionButton label="Share Report" variant="secondary" onPress={() => void handleShare()} />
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

      <View style={styles.kpiGrid}>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Fleet Score</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data?.fleetSafetyScore ?? 0}/100
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Monitored Hours</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data?.totalHoursMonitored ?? 0}h
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Critical Ratio</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data?.criticalSeverityRatio ?? 0}%
          </Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Total Trips</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>
            {data?.totalTrips ?? 0}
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
