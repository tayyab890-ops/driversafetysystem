import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import type { EnrolledDriverResult, PlanEntitlement } from '../../domain/types';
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
  const [vehicle, setVehicle] = useState('');
  const [sendEmail, setSendEmail] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [createdResult, setCreatedResult] = useState<EnrolledDriverResult | null>(null);
  const [plan, setPlan] = useState<PlanEntitlement | null>(null);

  const loadSeats = useCallback(async () => {
    try {
      const next = await entitlement.getEntitlement();
      setPlan(next);
    } catch {
      // Seat banner is best-effort; enroll still attempts and surfaces API errors
    }
  }, [entitlement]);

  useFocusEffect(
    useCallback(() => {
      void loadSeats();
    }, [loadSeats]),
  );

  const seatsUsed = plan?.driversUsed ?? 0;
  const seatCap = plan?.maxDrivers ?? 3;
  const seatsRemaining = Math.max(0, seatCap - seatsUsed);
  const atSeatCap = seatsRemaining <= 0;

  const handleEnroll = async () => {
    setError('');
    if (atSeatCap) {
      setError(
        `Driver seat limit reached (${seatsUsed}/${seatCap}). Upgrade to Fleet Pro on the Web Portal, or deactivate an existing driver.`,
      );
      return;
    }
    if (name.trim().length < 2) {
      setError('Enter the Driver full name (at least 2 characters).');
      return;
    }
    if (!email.includes('@')) {
      setError('Enter a valid Driver email address.');
      return;
    }
    if (password.trim().length > 0 && password.trim().length < 8) {
      setError('Temporary password must be at least 8 characters (or leave blank to auto-generate).');
      return;
    }

    setSaving(true);
    try {
      const result = await fleet.enrollDriver({
        name: name.trim(),
        email: email.trim(),
        password: password.trim() || undefined,
        phone: phone.trim() || undefined,
        vehicle: vehicle.trim() || undefined,
        sendEmail,
      });
      setCreatedResult(result);
      await loadSeats();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Driver account.');
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setName('');
    setEmail('');
    setPassword('');
    setPhone('');
    setVehicle('');
    setError('');
    setCreatedResult(null);
    void loadSeats();
  };

  if (createdResult) {
    return (
      <ScreenContainer>
        <View style={styles.successHeader}>
          <Ionicons name="checkmark-circle" size={44} color={palette.statusSafe} />
          <Text style={[styles.title, { color: palette.textPrimary }]}>Driver Account Created</Text>
          <Text style={[styles.sub, { color: palette.textSecondary }]}>
            The driver can now sign in on the DriveGuard mobile app using these credentials.
          </Text>
        </View>

        <SurfaceCard style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={[styles.credLabel, { color: palette.textSecondary }]}>Driver Name</Text>
            <Text style={[styles.credValue, { color: palette.textPrimary }]}>{createdResult.driver.name}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.credLabel, { color: palette.textSecondary }]}>Login Email</Text>
            <Text style={[styles.credValue, { color: palette.textPrimary }]}>{createdResult.driver.email}</Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.credLabel, { color: palette.textSecondary }]}>Assigned Vehicle</Text>
            <Text style={[styles.credValue, { color: palette.textPrimary }]}>{createdResult.driver.vehicle}</Text>
          </View>
          <View style={[styles.passwordBox, { backgroundColor: palette.bgElevated, borderColor: palette.accentPrimary }]}>
            <Text style={[styles.credLabel, { color: palette.textSecondary }]}>Temporary Password</Text>
            <Text style={[styles.passwordValue, { color: palette.accentPrimary }]} selectable>
              {createdResult.temporaryPassword ?? 'Set by admin'}
            </Text>
          </View>

          <View style={styles.rowBetween}>
            <Text style={[styles.credLabel, { color: palette.textSecondary }]}>Email Notification</Text>
            <StatusBadge
              label={createdResult.emailSent ? 'Emailed via SMTP' : 'Share Manually'}
              tone={createdResult.emailSent ? 'safe' : 'caution'}
            />
          </View>
          {createdResult.emailStatus ? (
            <Text style={[styles.sub, { color: palette.textSecondary }]}>{createdResult.emailStatus}</Text>
          ) : null}
        </SurfaceCard>

        <ActionButton label="Done — Back to Fleet" onPress={() => router.back()} />
        <ActionButton
          label="Enroll Another Driver"
          variant="secondary"
          disabled={atSeatCap}
          onPress={resetForm}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <ActionButton label="Cancel" variant="ghost" disabled={saving} onPress={() => router.back()} />
      </View>

      <Text style={[styles.title, { color: palette.textPrimary }]}>Create Driver Account</Text>
      <Text style={[styles.sub, { color: palette.textSecondary }]}>
        Provision login credentials for a Driver in your organization and optionally send an onboarding email.
      </Text>

      <SurfaceCard style={styles.seatCard}>
        <View style={styles.rowBetween}>
          <Text style={[styles.credValue, { color: palette.textPrimary }]}>Driver seats</Text>
          <StatusBadge
            label={`${seatsUsed}/${seatCap} used · ${seatsRemaining} left`}
            tone={atSeatCap ? 'critical' : 'accent'}
          />
        </View>
        <Text style={[styles.sub, { color: palette.textSecondary }]}>
          {atSeatCap
            ? 'Seat limit reached. Upgrade to Fleet Pro on the Web Portal or deactivate a driver before enrolling more.'
            : `Free fleets include ${seatCap} seats; Pro expands capacity. Plans unlock on the DriveGuard Web Portal.`}
        </Text>
      </SurfaceCard>

      {error ? <ErrorBanner message={error} tone="error" onDismiss={() => setError('')} /> : null}

      <SurfaceCard style={styles.card}>
        <TextField label="Full Name" value={name} onChangeText={setName} placeholder="Jordan Vance" />
        <TextField
          label="Driver Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="jordan@company.com"
        />
        <View style={styles.pwSection}>
          <TextField
            label="Temporary Password (Optional)"
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            placeholder="Leave blank to auto-generate"
          />
          <ActionButton
            label="Generate Secure Temporary Password"
            variant="secondary"
            disabled={saving || atSeatCap}
            onPress={() => setPassword(generateSamplePassword())}
          />
        </View>
        <TextField
          label="Vehicle ID"
          value={vehicle}
          onChangeText={setVehicle}
          autoCapitalize="characters"
          placeholder="TRK-770"
        />
        <TextField
          label="Phone Number"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+1-555-0177"
        />

        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={[styles.credValue, { color: palette.textPrimary }]}>Email Credentials to Driver</Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              Sends welcome email via configured SMTP server.
            </Text>
          </View>
          <Switch value={sendEmail} onValueChange={setSendEmail} disabled={saving || atSeatCap} />
        </View>

        <ActionButton
          label={atSeatCap ? 'Seat Limit Reached' : 'Create Driver Account'}
          loading={saving}
          disabled={atSeatCap}
          onPress={() => void handleEnroll()}
        />
      </SurfaceCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
  },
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
    lineHeight: 20,
  },
  card: {
    gap: Spacing.md,
  },
  seatCard: {
    gap: Spacing.xs,
  },
  pwSection: {
    gap: Spacing.xs,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  switchText: {
    flex: 1,
    gap: 2,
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
});
