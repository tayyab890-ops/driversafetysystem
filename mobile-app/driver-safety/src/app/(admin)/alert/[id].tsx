import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import { TextField } from '../../../components/ui/TextField';
import type { SafetyAlert } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function AdminAlertTriageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [alert, setAlert] = useState<SafetyAlert | null>(null);
  const [driverPhone, setDriverPhone] = useState<string | undefined>(undefined);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingAction, setSavingAction] = useState<'cleared' | 'escalated' | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadAlert = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const found = await fleet.getAlertDetail(id);
      setAlert(found);
      if (found.triageNote) setNote(found.triageNote);
      const detail = await fleet.getDriverDetail(found.driverId).catch(() => null);
      setDriverPhone(detail?.phone);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load alert details.');
    } finally {
      setLoading(false);
    }
  }, [id, fleet]);

  useFocusEffect(
    useCallback(() => {
      void loadAlert();
    }, [loadAlert]),
  );

  const handleTriage = async (status: 'cleared' | 'escalated') => {
    if (!alert) return;
    setSavingAction(status);
    setError('');
    setSuccess('');
    try {
      const updated = await fleet.triageAlert(alert.id, status, note.trim() || undefined);
      setAlert(updated);
      setSuccess(
        status === 'escalated'
          ? 'Alert escalated and email notification dispatched.'
          : 'Alert marked safe and cleared.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update alert triage.');
    } finally {
      setSavingAction(null);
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

      {success ? (
        <ErrorBanner message={success} tone="success" onDismiss={() => setSuccess('')} />
      ) : null}

      {loading ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>Loading alert details...</Text>
        </SurfaceCard>
      ) : !alert ? (
        <SurfaceCard>
          <EmptyState
            icon="alert-circle-outline"
            title="Alert Not Found"
            description="This Safety Alert is unavailable."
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
            <Text style={[styles.title, { color: palette.textPrimary }]}>{alert.title}</Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>{alert.description}</Text>
            <Text style={[styles.caption, { color: palette.textSecondary }]}>
              Category: {alert.category} • Driver: {alert.driverName} • Vehicle: {alert.vehicle} •{' '}
              {new Date(alert.timestamp).toLocaleString()}
            </Text>
          </SurfaceCard>

          {alert.category === 'weapon' || alert.metadata?.requiresVerification ? (
            <SurfaceCard style={styles.card}>
              <Text style={[styles.title, { color: palette.textPrimary, fontSize: Typography.subtitle }]}>
                Unconfirmed weapon candidate
              </Text>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>
                YOLO flagged a cabin object (Gun / knife / grenade / explosion). This is not verified.
                Review with the driver before escalating to law enforcement.
              </Text>
              {alert.metadata?.objectClass ? (
                <Text style={[styles.caption, { color: palette.textSecondary }]}>
                  Model class: {alert.metadata.objectClass}
                </Text>
              ) : null}
            </SurfaceCard>
          ) : null}

          {alert.category === 'phone' ? (
            <SurfaceCard style={styles.card}>
              <Text style={[styles.title, { color: palette.textPrimary, fontSize: Typography.subtitle }]}>
                Phone object detection
              </Text>
              <Text style={[styles.sub, { color: palette.textSecondary }]}>
                Server YOLO detected a phone in the cabin feed. Coach the driver; head-down alone is not
                treated as a phone object.
              </Text>
            </SurfaceCard>
          ) : null}

          {driverPhone ? (
            <ActionButton
              label={`Call Driver (${driverPhone})`}
              variant="secondary"
              onPress={() =>
                void fleet.callDriver(driverPhone).catch((err) =>
                  setError(err instanceof Error ? err.message : 'Unable to open phone dialer.'),
                )
              }
            />
          ) : null}

          <SurfaceCard style={styles.card}>
            <TextField
              label="Triage Note"
              value={note}
              onChangeText={setNote}
              placeholder="Record verification or dispatch action..."
              multiline
            />
            <View style={styles.triageButtons}>
              <ActionButton
                label="Mark Safe"
                variant="safe"
                loading={savingAction === 'cleared'}
                disabled={savingAction !== null}
                onPress={() => void handleTriage('cleared')}
                style={styles.flexBtn}
              />
              <ActionButton
                label="Escalate"
                variant="danger"
                loading={savingAction === 'escalated'}
                disabled={savingAction !== null}
                onPress={() => void handleTriage('escalated')}
                style={styles.flexBtn}
              />
            </View>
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
  card: {
    gap: Spacing.md,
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
  sub: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  caption: {
    fontSize: Typography.caption,
  },
  triageButtons: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  flexBtn: {
    flex: 1,
  },
});
