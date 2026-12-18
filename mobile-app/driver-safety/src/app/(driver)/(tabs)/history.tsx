import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { NightHeroPanel } from '../../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { SimpleTrendChart } from '../../../components/ui/SimpleTrendChart';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import { TextField } from '../../../components/ui/TextField';
import type { DriverWeeklyReport, SafetyAlert, Trip } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

type HistorySegment = 'trips' | 'alerts' | 'reports';

export default function DriverHistoryScreen() {
  const router = useRouter();
  const { syncQueue, platform } = useAppModules();
  const { palette } = useCalmTheme();

  const [segment, setSegment] = useState<HistorySegment>('trips');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripPage, setTripPage] = useState(1);
  const [tripPages, setTripPages] = useState(1);

  const [alerts, setAlerts] = useState<SafetyAlert[]>([]);
  const [alertSearch, setAlertSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [severityFilter, setSeverityFilter] = useState<string>('all');

  const [report, setReport] = useState<DriverWeeklyReport | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');

  const loadSegment = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      if (segment === 'trips') {
        const res = await syncQueue.listTrips(1, 15);
        setTrips(res.items);
        setTripPage(res.page);
        setTripPages(res.pages);
      } else if (segment === 'alerts') {
        const res = await syncQueue.listAlerts({
          page: 1,
          limit: 30,
          category: categoryFilter,
          severity: severityFilter,
        });
        setAlerts(res.items);
      } else {
        const rep = await syncQueue.getWeeklyReport();
        setReport(rep);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load history data.');
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, [segment, syncQueue, categoryFilter, severityFilter]);

  useFocusEffect(
    useCallback(() => {
      void loadSegment();
    }, [loadSegment]),
  );

  const handleLoadMoreTrips = async () => {
    if (tripPage >= tripPages || loadingMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const res = await syncQueue.listTrips(tripPage + 1, 15);
      setTrips((prev) => [...prev, ...res.items]);
      setTripPage(res.page);
      setTripPages(res.pages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load more trips.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleShareReport = async () => {
    if (!report) return;
    setSharing(true);
    setError('');
    try {
      const lines = [
        'DriveGuard AI Weekly Safety Summary',
        `Trips Monitored: ${report.totalTrips}`,
        `Total Hours: ${report.totalHoursMonitored}`,
        `Total Mileage: ${report.totalMiles} mi`,
        `Average Safety Score: ${report.weeklySafetyAverage}/100`,
        `Drowsiness Alerts: ${report.drowsinessCount}`,
        `Distraction Alerts: ${report.distractionCount}`,
        `Face Absent Alerts: ${report.faceAbsentCount}`,
      ].join('\n');
      await platform.shareTextFile('driveguard-weekly-report.txt', lines, 'text/plain');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share safety report.');
    } finally {
      setSharing(false);
    }
  };

  const visibleAlerts = alerts.filter((a) => {
    const q = alertSearch.trim().toLowerCase();
    return (
      !q ||
      a.title.toLowerCase().includes(q) ||
      a.description.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q)
    );
  });

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadSegment()}>
      <NightHeroPanel tone="dusk">
        <Text style={styles.titleHero}>History & Reports</Text>
      </NightHeroPanel>

      <SegmentedControl<HistorySegment>
        value={segment}
        onChange={setSegment}
        options={[
          { value: 'trips', label: 'Trips' },
          { value: 'alerts', label: 'Safety Alerts' },
          { value: 'reports', label: 'Reports' },
        ]}
      />

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadSegment()} />
      ) : null}

      {initialLoading ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator color={palette.accentPrimary} />
          <Text style={[styles.rowSub, { color: palette.textSecondary }]}>Loading history...</Text>
        </SurfaceCard>
      ) : null}

      {segment === 'trips' ? (
        <View style={styles.listWrap}>
          {trips.length === 0 ? (
            <SurfaceCard>
              <EmptyState
                icon="car-outline"
                title="No Recorded Trips"
                description="Completed and active Trips appear here, including offline trips."
              />
            </SurfaceCard>
          ) : (
            trips.map((trip) => (
              <Pressable
                key={trip.clientUuid}
                onPress={() => router.push(`/(driver)/session/${trip.clientUuid}`)}
              >
                <SurfaceCard style={styles.rowCard}>
                  <View style={styles.rowHeader}>
                    <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                      {trip.vehicle}
                    </Text>
                    <StatusBadge
                      label={`${trip.safetyScore}/100`}
                      tone={trip.safetyScore >= 85 ? 'safe' : trip.safetyScore >= 70 ? 'caution' : 'critical'}
                    />
                  </View>
                  <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                    {trip.durationMinutes} min • {trip.mileage.toFixed(1)} mi • {trip.alertCount} alerts
                  </Text>
                  <View style={styles.rowHeader}>
                    <Text style={[styles.caption, { color: palette.textSecondary }]}>
                      {new Date(trip.startTime).toLocaleString()}
                    </Text>
                    <StatusBadge
                      label={trip.syncStatus === 'pending' ? 'Queued Offline' : 'Synced'}
                      tone={trip.syncStatus === 'pending' ? 'caution' : 'neutral'}
                    />
                  </View>
                </SurfaceCard>
              </Pressable>
            ))
          )}
          {tripPage < tripPages ? (
            <ActionButton
              label="Load More Trips"
              variant="secondary"
              loading={loadingMore}
              onPress={() => void handleLoadMoreTrips()}
            />
          ) : null}
        </View>
      ) : null}

      {segment === 'alerts' ? (
        <View style={styles.listWrap}>
          <SurfaceCard style={styles.filterCard}>
            <TextField
              label="Search Alerts"
              value={alertSearch}
              onChangeText={setAlertSearch}
              placeholder="Search title or category"
            />
            <SegmentedControl
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'drowsiness', label: 'Drowsy' },
                { value: 'distraction', label: 'Distract' },
                { value: 'phone', label: 'Phone' },
                { value: 'weapon', label: 'Weapon' },
                { value: 'face_absent', label: 'Absent' },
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

          {visibleAlerts.length === 0 ? (
            <SurfaceCard>
              <EmptyState
                icon="checkmark-circle-outline"
                title="No Matching Alerts"
                description="Adjust your filters or complete more Trips."
              />
            </SurfaceCard>
          ) : (
            visibleAlerts.map((alert) => (
              <Pressable key={alert.clientUuid} onPress={() => router.push(`/(driver)/alert/${alert.id}`)}>
                <SurfaceCard style={styles.rowCard}>
                  <View style={styles.rowHeader}>
                    <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>{alert.title}</Text>
                    <StatusBadge
                      label={alert.severity.toUpperCase()}
                      tone={alert.severity === 'critical' ? 'critical' : alert.severity === 'high' ? 'caution' : 'neutral'}
                    />
                  </View>
                  <Text style={[styles.rowSub, { color: palette.textSecondary }]}>{alert.description}</Text>
                  <Text style={[styles.caption, { color: palette.textSecondary }]}>
                    {alert.driverAcknowledgedAt ? 'Acknowledged' : 'Tap to acknowledge'}
                  </Text>
                </SurfaceCard>
              </Pressable>
            ))
          )}
        </View>
      ) : null}

      {segment === 'reports' ? (
        <View style={styles.listWrap}>
          {!report || !report.hasData ? (
            <SurfaceCard>
              <EmptyState
                icon="bar-chart-outline"
                title="No Weekly Report Data"
                description="Record at least one Trip to generate weekly trends and compliance metrics."
              />
            </SurfaceCard>
          ) : (
            <>
              <SurfaceCard style={styles.rowCard}>
                <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                  Weekly Safety Summary
                </Text>
                <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                  Average Score: {report.weeklySafetyAverage}/100 • {report.totalTrips} Trips •{' '}
                  {report.totalHoursMonitored} hrs • {report.totalMiles} mi
                </Text>
                <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                  {report.drowsinessCount} drowsiness, {report.distractionCount} distraction, and{' '}
                  {report.faceAbsentCount} face-absent alerts logged.
                </Text>
              </SurfaceCard>

              <SurfaceCard>
                <SimpleTrendChart
                  title="Weekly Safety Score"
                  variant="line"
                  maxValue={100}
                  data={report.dailyScores.map((d) => ({ label: d.label, value: d.score }))}
                />
              </SurfaceCard>

              <SurfaceCard>
                <SimpleTrendChart
                  title="Hourly Alert Distribution"
                  variant="bar"
                  data={report.hourlyAlerts.map((h) => ({ label: h.label, value: h.count }))}
                />
              </SurfaceCard>

              <ActionButton
                label="Share Safety Report"
                loading={sharing}
                onPress={() => void handleShareReport()}
              />
            </>
          )}
        </View>
      ) : null}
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
  listWrap: {
    gap: Spacing.md,
  },
  filterCard: {
    gap: Spacing.md,
  },
  rowCard: {
    gap: Spacing.xs + 2,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
    flex: 1,
    paddingRight: Spacing.sm,
  },
  rowSub: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  caption: {
    fontSize: Typography.caption,
  },
});
