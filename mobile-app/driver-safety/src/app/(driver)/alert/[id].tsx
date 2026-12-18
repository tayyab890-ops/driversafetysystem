import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import type { SafetyAlert } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function DriverAlertDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { syncQueue } = useAppModules();
  const { palette } = useCalmTheme();

  const [alert, setAlert] = useState<SafetyAlert | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAlert = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const res = await syncQueue.listAlerts({ page: 1, limit: 100 });
      const found = res.items.find((a) => a.id === id || a.clientUuid === id) ?? null;
      setAlert(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load alert details.');
    } finally {
      setLoading(false);
    }
  }, [id, syncQueue]);

  useFocusEffect(
    useCallback(() => {
      void loadAlert();
    }, [loadAlert]),
  );

  const handleAcknowledge = async () => {
    if (!alert) return;
    setError('');
    setSaving(true);
    try {
      await syncQueue.acknowledgeAlert(alert.id);
      setAlert({ ...alert, driverAcknowledgedAt: new Date().toISOString() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit acknowledgement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <ActionButton label="Close" variant="ghost" onPress={() => router.back()} />
      </View>

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadAlert()} />
      ) : null}

      {loading ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>Loading alert...</Text>
        </SurfaceCard>
      ) : !alert ? (
        <SurfaceCard>
          <EmptyState
            icon="alert-circle-outline"
            title="Alert Not Found"
            description="This Safety Alert could not be loaded."
          />
        </SurfaceCard>
      ) : (
        <>
          <SurfaceCard style={styles.card}>
            <View style={styles.rowBetween}>
              <StatusBadge
                label={alert.severity.toUpperCase()}
                tone={alert.severity === 'critical' ? 'critical' : 'caution'}
              />
              <StatusBadge
                label={alert.driverAcknowledgedAt ? 'Acknowledged' : 'Pending'}
                tone={alert.driverAcknowledgedAt ? 'safe' : 'neutral'}
              />
            </View>
            <Text style={[styles.title, { color: palette.textPrimary }]}>{alert.title}</Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>{alert.description}</Text>
            <Text style={[styles.caption, { color: palette.textSecondary }]}>
              Category: {alert.category} • Confidence: {Math.round(alert.confidence * 100)}% •{' '}
              {new Date(alert.timestamp).toLocaleString()}
            </Text>
          </SurfaceCard>

          {alert.category === 'weapon' || alert.metadata?.requiresVerification ? (
            <SurfaceCard style={styles.card}>
              <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
                Human verification required
              </Text>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>
                This is an unconfirmed cabin threat candidate from weapon YOLO — not proof. Stay calm,
                keep driving safely if you can, and let fleet dispatch review the alert.
              </Text>
              {alert.metadata?.objectClass ? (
                <Text style={[styles.caption, { color: palette.textSecondary }]}>
                  Detected class: {alert.metadata.objectClass}
                </Text>
              ) : null}
            </SurfaceCard>
          ) : null}

          {alert.category === 'phone' ? (
            <SurfaceCard style={styles.card}>
              <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Phone object</Text>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>
                A phone was detected in the cabin camera. Put it away and keep your eyes on the road.
              </Text>
            </SurfaceCard>
          ) : null}

          {alert.metadata ? (
            <SurfaceCard style={styles.card}>
              <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Sensor Context</Text>
              {alert.metadata.ear !== undefined ? (
                <Text style={[styles.sub, { color: palette.textSecondary }]}>
                  Eye Aspect Ratio (EAR): {alert.metadata.ear.toFixed(3)}
                </Text>
              ) : null}
              {alert.metadata.yaw !== undefined ? (
                <Text style={[styles.sub, { color: palette.textSecondary }]}>
                  Head Yaw / Pitch: {alert.metadata.yaw.toFixed(1)}° / {(alert.metadata.pitch ?? 0).toFixed(1)}°
                </Text>
              ) : null}
              {alert.metadata.elapsedMs !== undefined ? (
                <Text style={[styles.sub, { color: palette.textSecondary }]}>
                  Duration: {(alert.metadata.elapsedMs / 1000).toFixed(2)}s
                </Text>
              ) : null}
              {alert.metadata.objectClass ? (
                <Text style={[styles.sub, { color: palette.textSecondary }]}>
                  Object class: {alert.metadata.objectClass}
                </Text>
              ) : null}
            </SurfaceCard>
          ) : null}

          {!alert.driverAcknowledgedAt ? (
            <ActionButton
              label="Acknowledge Safety Alert"
              loading={saving}
              onPress={() => void handleAcknowledge()}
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
    justifyContent: 'flex-start',
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.md,
  },
  card: {
    gap: Spacing.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: Typography.titleMd,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: Typography.subtitle,
    fontWeight: '700',
  },
  sub: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  caption: {
    fontSize: Typography.caption,
  },
});
