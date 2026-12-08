import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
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
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    void syncQueue.listAlerts({ page: 1, limit: 100 }).then((res) => {
      const found = res.items.find((a) => a.id === id || a.clientUuid === id) ?? null;
      setAlert(found);
    });
  }, [id, syncQueue]);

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

      {!alert ? (
        <SurfaceCard>
          <EmptyState
            icon="alert-circle-outline"
            title="Alert Not Found"
            description="This Safety Alert could not be loaded."
          />
        </SurfaceCard>
      ) : (
        <>
          {error ? (
            <SurfaceCard style={{ backgroundColor: palette.statusCriticalBg, borderColor: palette.statusCritical }}>
              <Text style={[styles.sub, { color: palette.statusCritical }]}>{error}</Text>
            </SurfaceCard>
          ) : null}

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
