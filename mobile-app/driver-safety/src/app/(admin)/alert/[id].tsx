import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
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
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    void fleet.listAlerts({ page: 1, limit: 100, triageStatus: 'all' }).then(async (res) => {
      const found = res.items.find((a) => a.id === id) ?? null;
      setAlert(found);
      if (found?.triageNote) setNote(found.triageNote);
      if (found) {
        const detail = await fleet.getDriverDetail(found.driverId).catch(() => null);
        setDriverPhone(detail?.phone);
      }
    });
  }, [id, fleet]);

  const handleTriage = async (status: 'cleared' | 'escalated') => {
    if (!alert) return;
    setSaving(true);
    try {
      const updated = await fleet.triageAlert(alert.id, status, note.trim() || undefined);
      setAlert(updated);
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
              Driver: {alert.driverName} • Vehicle: {alert.vehicle} •{' '}
              {new Date(alert.timestamp).toLocaleString()}
            </Text>
          </SurfaceCard>

          {driverPhone ? (
            <ActionButton
              label={`Call Driver (${driverPhone})`}
              variant="secondary"
              onPress={() => void fleet.callDriver(driverPhone)}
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
                loading={saving}
                onPress={() => void handleTriage('cleared')}
                style={styles.flexBtn}
              />
              <ActionButton
                label="Escalate"
                variant="danger"
                loading={saving}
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
