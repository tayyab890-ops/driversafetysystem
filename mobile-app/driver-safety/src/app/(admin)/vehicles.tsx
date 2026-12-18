import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import type { FleetVehicle } from '../../domain/types';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

export default function VehiclesScreen() {
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [items, setItems] = useState<FleetVehicle[]>([]);
  const [label, setLabel] = useState('');
  const [plate, setPlate] = useState('');
  const [makeModel, setMakeModel] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const next = await fleet.listVehicles(false);
      setItems(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load vehicles.');
    } finally {
      setRefreshing(false);
    }
  }, [fleet]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const handleCreate = async () => {
    setError('');
    if (!label.trim()) {
      setError('Enter a vehicle label.');
      return;
    }
    setSaving(true);
    try {
      await fleet.createVehicle({
        label: label.trim(),
        plate: plate.trim() || undefined,
        makeModel: makeModel.trim() || undefined,
      });
      setLabel('');
      setPlate('');
      setMakeModel('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create vehicle.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (veh: FleetVehicle) => {
    setError('');
    try {
      await fleet.updateVehicle(veh.id, { isActive: !veh.isActive });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update vehicle.');
    }
  };

  const handleDelete = async (veh: FleetVehicle) => {
    setError('');
    try {
      await fleet.deleteVehicle(veh.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete vehicle.');
    }
  };

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void load()}>
      <View style={styles.topRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
      </View>

      <Text style={[styles.title, { color: palette.textPrimary }]}>Vehicles</Text>
      <Text style={[styles.sub, { color: palette.textSecondary }]}>
        Create units, then assign on enroll or driver detail.
      </Text>

      {error ? <ErrorBanner message={error} tone="error" onDismiss={() => setError('')} /> : null}

      <SurfaceCard style={styles.card}>
        <TextField label="Label" value={label} onChangeText={setLabel} placeholder="TRK-770" />
        <TextField label="Plate" value={plate} onChangeText={setPlate} placeholder="Optional" />
        <TextField
          label="Make / model"
          value={makeModel}
          onChangeText={setMakeModel}
          placeholder="Optional"
        />
        <ActionButton label="Add vehicle" loading={saving} onPress={() => void handleCreate()} />
      </SurfaceCard>

      {items.map((veh) => (
        <SurfaceCard key={veh.id} style={styles.card}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={[styles.rowTitle, { color: palette.textPrimary }]} numberOfLines={1}>
                {veh.label}
              </Text>
              <Text style={[styles.sub, { color: palette.textSecondary }]} numberOfLines={1}>
                {[veh.plate, veh.makeModel].filter(Boolean).join(' · ') || veh.id}
              </Text>
            </View>
            <StatusBadge label={veh.isActive ? 'Active' : 'Off'} tone={veh.isActive ? 'safe' : 'caution'} />
          </View>
          <View style={styles.actions}>
            <Pressable onPress={() => void handleToggle(veh)}>
              <Text style={[styles.link, { color: palette.textPrimary }]}>
                {veh.isActive ? 'Deactivate' : 'Activate'}
              </Text>
            </Pressable>
            <Pressable onPress={() => void handleDelete(veh)}>
              <Text style={[styles.link, { color: palette.statusCritical }]}>Delete</Text>
            </Pressable>
          </View>
        </SurfaceCard>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row' },
  title: { fontSize: Typography.titleLg, fontWeight: '700' },
  sub: { fontSize: Typography.bodySm },
  card: { gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: Typography.body, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: Spacing.lg },
  link: { fontSize: Typography.bodySm, fontWeight: '600' },
});
