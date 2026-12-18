import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import type { EnrolledDriverResult, FleetVehicle, PlanEntitlement } from '../../domain/types';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

function generateSamplePassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) =>
    Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `DG-${pick(4)}-${pick(4)}!`;
}

export default function EnrollDriverScreen() {
  const router = useRouter();
  const { fleet, entitlement } = useAppModules();
  const { palette } = useCalmTheme();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [vehicles, setVehicles] = useState<FleetVehicle[]>([]);
  const [sendEmail, setSendEmail] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [createdResult, setCreatedResult] = useState<EnrolledDriverResult | null>(null);
  const [plan, setPlan] = useState<PlanEntitlement | null>(null);

  const loadSeats = useCallback(async () => {
    try {
      const [next, veh] = await Promise.all([
        entitlement.getEntitlement(),
        fleet.listVehicles(true).catch(() => [] as FleetVehicle[]),
      ]);
      setPlan(next);
      setVehicles(veh);
    } catch {
      // best-effort
    }
  }, [entitlement, fleet]);

  useFocusEffect(
    useCallback(() => {
      void loadSeats();
    }, [loadSeats]),
  );

  const seatsUsed = plan?.driversUsed ?? 0;
  const seatCap = plan?.maxDrivers ?? 3;
  const seatsRemaining = Math.max(0, seatCap - seatsUsed);
  const atSeatCap = seatsRemaining <= 0;
  const selectedVehicle = vehicles.find((v) => v.id === vehicleId);

  const handleEnroll = async () => {
    setError('');
    if (atSeatCap) {
      setError(`Seat limit reached (${seatsUsed}/${seatCap}).`);
      return;
    }
    if (name.trim().length < 2) {
      setError('Enter the driver name.');
      return;
    }
    if (!email.includes('@')) {
      setError('Enter a valid email.');
      return;
    }
    if (password.trim().length > 0 && password.trim().length < 8) {
      setError('Temp password must be 8+ characters (or leave blank).');
      return;
    }

    setSaving(true);
    try {
      const result = await fleet.enrollDriver({
        name: name.trim(),
        email: email.trim(),
        password: password.trim() || undefined,
        phone: phone.trim() || undefined,
        vehicle: vehicleId || undefined,
        sendEmail,
      });
      setCreatedResult(result);
      await loadSeats();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create driver.');
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setName('');
    setEmail('');
    setPassword('');
    setPhone('');
    setVehicleId(null);
    setError('');
    setCreatedResult(null);
    void loadSeats();
  };

  if (createdResult) {
    return (
      <ScreenContainer>
        <View style={styles.successHeader}>
          <Ionicons name="checkmark-circle" size={40} color={palette.statusSafe} />
          <Text style={[styles.title, { color: palette.textPrimary }]}>Driver created</Text>
        </View>

        <SurfaceCard style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={[styles.credLabel, { color: palette.textSecondary }]}>Name</Text>
            <Text style={[styles.credValue, { color: palette.textPrimary }]} numberOfLines={1}>
              {createdResult.driver.name}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.credLabel, { color: palette.textSecondary }]}>Email</Text>
            <Text style={[styles.credValue, { color: palette.textPrimary }]} numberOfLines={1}>
              {createdResult.driver.email}
            </Text>
          </View>
          <View style={[styles.passwordBox, { backgroundColor: palette.bgElevated, borderColor: palette.accentPrimary }]}>
            <Text style={[styles.credLabel, { color: palette.textSecondary }]}>Temp password</Text>
            <Text style={[styles.passwordValue, { color: palette.textPrimary }]} selectable>
              {createdResult.temporaryPassword ?? '—'}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.credLabel, { color: palette.textSecondary }]}>Email</Text>
            <StatusBadge
              label={createdResult.emailSent ? 'Emailed' : 'Share manually'}
              tone={createdResult.emailSent ? 'safe' : 'caution'}
            />
          </View>
        </SurfaceCard>

        <ActionButton label="Done" onPress={() => router.back()} />
        <ActionButton
          label="Enroll another"
          variant="secondary"
          disabled={atSeatCap}
          onPress={resetForm}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <ActionButton label="Cancel" variant="ghost" disabled={saving} onPress={() => router.back()} />
      <Text style={[styles.title, { color: palette.textPrimary }]}>Enroll driver</Text>
      <Text style={[styles.sub, { color: palette.textSecondary }]}>
        Seats {seatsUsed}/{seatCap}
      </Text>

      {error ? <ErrorBanner message={error} tone="error" onDismiss={() => setError('')} /> : null}

      <SurfaceCard style={styles.card}>
        <TextField label="Name" value={name} onChangeText={setName} placeholder="Jordan Vance" />
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="jordan@company.com"
        />
        <View style={styles.pwSection}>
          <TextField
            label="Temp password"
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            placeholder="Blank = auto"
          />
          <ActionButton
            label="Generate"
            variant="secondary"
            disabled={saving || atSeatCap}
            onPress={() => setPassword(generateSamplePassword())}
          />
        </View>
        <TextField
          label="Phone"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+1-555-0177"
        />

        <Text style={[styles.credValue, { color: palette.textPrimary }]}>Vehicle</Text>
        {vehicles.length === 0 ? (
          <Text style={[styles.sub, { color: palette.textSecondary }]}>
            No vehicles yet. Add some in Vehicles, or leave unassigned.
          </Text>
        ) : (
          <View style={styles.vehicleList}>
            <Pressable
              onPress={() => setVehicleId(null)}
              style={[
                styles.vehicleChip,
                {
                  borderColor: !vehicleId ? palette.accentPrimary : palette.borderHairline,
                  backgroundColor: !vehicleId ? palette.bgElevated : 'transparent',
                },
              ]}
            >
              <Text style={{ color: palette.textPrimary, fontSize: Typography.caption }}>Unassigned</Text>
            </Pressable>
            {vehicles.map((v) => (
              <Pressable
                key={v.id}
                onPress={() => setVehicleId(v.id)}
                style={[
                  styles.vehicleChip,
                  {
                    borderColor: vehicleId === v.id ? palette.accentPrimary : palette.borderHairline,
                    backgroundColor: vehicleId === v.id ? palette.bgElevated : 'transparent',
                  },
                ]}
              >
                <Text style={{ color: palette.textPrimary, fontSize: Typography.caption }} numberOfLines={1}>
                  {v.label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        {selectedVehicle ? (
          <Text style={[styles.sub, { color: palette.textSecondary }]} numberOfLines={1}>
            Selected: {selectedVehicle.label}
          </Text>
        ) : null}

        <View style={styles.switchRow}>
          <Text style={[styles.credValue, { color: palette.textPrimary, flex: 1 }]}>Email credentials</Text>
          <Switch value={sendEmail} onValueChange={setSendEmail} disabled={saving || atSeatCap} />
        </View>

        <ActionButton
          label={atSeatCap ? 'Seat limit reached' : 'Create driver'}
          loading={saving}
          disabled={atSeatCap}
          onPress={() => void handleEnroll()}
        />
      </SurfaceCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  successHeader: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.md,
  },
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  sub: {
    fontSize: Typography.bodySm,
    lineHeight: 18,
  },
  card: {
    gap: Spacing.md,
  },
  pwSection: {
    gap: Spacing.xs,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  credLabel: {
    fontSize: Typography.caption,
    fontWeight: '600',
  },
  credValue: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
    flexShrink: 1,
  },
  passwordBox: {
    padding: Spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  passwordValue: {
    fontSize: Typography.titleMd,
    fontWeight: '700',
    letterSpacing: 1,
  },
  vehicleList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  vehicleChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    maxWidth: '100%',
  },
});
