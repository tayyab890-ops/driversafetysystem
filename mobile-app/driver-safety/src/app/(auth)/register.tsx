import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

type RegisterMode = 'choose' | 'personal' | 'fleet';

export default function RegisterScreen() {
  const router = useRouter();
  const { auth } = useAppModules();
  const { palette } = useCalmTheme();

  const [mode, setMode] = useState<RegisterMode>('choose');
  const [organizationName, setOrganizationName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const resetForm = () => {
    setOrganizationName('');
    setName('');
    setEmail('');
    setPhone('');
    setVehicleId('');
    setPassword('');
    setConfirmPassword('');
    setError('');
  };

  const validateShared = (): string | null => {
    if (name.trim().length < 2) return 'Enter your full name (at least 2 characters).';
    if (!email.includes('@')) return 'Enter a valid email address.';
    if (password.length < 8) return 'Password must be at least 8 characters.';
    if (password !== confirmPassword) return 'Passwords do not match.';
    return null;
  };

  const handleRegisterPersonal = async () => {
    setError('');
    const shared = validateShared();
    if (shared) {
      setError(shared);
      return;
    }
    setLoading(true);
    try {
      await auth.registerPersonalDriver({
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || undefined,
        vehicleId: vehicleId.trim() || undefined,
      });
      router.replace('/(driver)/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Personal Driver account.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterFleet = async () => {
    setError('');
    if (organizationName.trim().length < 2) {
      setError('Enter your company or fleet organization name.');
      return;
    }
    const shared = validateShared();
    if (shared) {
      setError(shared);
      return;
    }
    setLoading(true);
    try {
      await auth.registerFleetAdmin({
        organizationName: organizationName.trim(),
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
      });
      router.replace('/(admin)/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register Fleet Manager account.');
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'choose') {
    return (
      <ScreenContainer>
        <View style={styles.header}>
          <Text style={[styles.title, { color: palette.textPrimary }]}>Create Account</Text>
          <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
            Choose how you will use DriveGuard. Personal and Fleet accounts stay separate — create both if you need them.
          </Text>
        </View>

        <Pressable
          onPress={() => {
            resetForm();
            setMode('personal');
          }}
        >
          <SurfaceCard style={styles.choiceCard}>
            <View style={styles.choiceRow}>
              <Ionicons name="car-outline" size={28} color={palette.accentPrimary} />
              <View style={styles.choiceText}>
                <Text style={[styles.choiceTitle, { color: palette.textPrimary }]}>Personal Driver</Text>
                <Text style={[styles.choiceSub, { color: palette.textSecondary }]}>
                  Solo monitoring for yourself. Driver workspace only. Free plan includes 10 trips.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={palette.textSecondary} />
            </View>
          </SurfaceCard>
        </Pressable>

        <Pressable
          onPress={() => {
            resetForm();
            setMode('fleet');
          }}
        >
          <SurfaceCard style={styles.choiceCard}>
            <View style={styles.choiceRow}>
              <Ionicons name="people-outline" size={28} color={palette.accentPrimary} />
              <View style={styles.choiceText}>
                <Text style={[styles.choiceTitle, { color: palette.textPrimary }]}>Fleet Manager</Text>
                <Text style={[styles.choiceSub, { color: palette.textSecondary }]}>
                  Enroll drivers, assign vehicles, and monitor live safety alerts. Free plan includes 3 driver seats.
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={palette.textSecondary} />
            </View>
          </SurfaceCard>
        </Pressable>

        <SurfaceCard style={styles.noteCard}>
          <Text style={[styles.choiceSub, { color: palette.textSecondary }]}>
            Already enrolled by a Fleet Manager? Skip signup and sign in with the credentials they emailed you.
          </Text>
        </SurfaceCard>

        <View style={styles.footer}>
          <Link href="/(auth)/login" asChild>
            <ActionButton label="Back to Sign In" variant="ghost" onPress={() => {}} />
          </Link>
        </View>
      </ScreenContainer>
    );
  }

  const isPersonal = mode === 'personal';

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <ActionButton
          label="Change account type"
          variant="ghost"
          disabled={loading}
          onPress={() => {
            resetForm();
            setMode('choose');
          }}
        />
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          {isPersonal ? 'Personal Driver Signup' : 'Fleet Manager Signup'}
        </Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          {isPersonal
            ? 'Create your solo driver account. You will use the driver workspace only.'
            : 'Create your fleet organization and admin console to enroll drivers.'}
        </Text>
      </View>

      {error ? <ErrorBanner message={error} tone="error" onDismiss={() => setError('')} /> : null}

      <SurfaceCard style={styles.card}>
        {!isPersonal ? (
          <TextField
            label="Organization / Fleet Name"
            value={organizationName}
            onChangeText={setOrganizationName}
            placeholder="e.g. SafeHaul Logistics"
          />
        ) : null}
        <TextField
          label={isPersonal ? 'Full Name' : 'Fleet Manager Full Name'}
          value={name}
          onChangeText={setName}
          placeholder={isPersonal ? 'Alex Mercer' : 'Sarah Jenkins'}
        />
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          placeholder={isPersonal ? 'you@email.com' : 'manager@company.com'}
        />
        {isPersonal ? (
          <TextField
            label="Vehicle ID (Optional)"
            value={vehicleId}
            onChangeText={setVehicleId}
            autoCapitalize="characters"
            placeholder="MY-CAR-01"
          />
        ) : null}
        <TextField
          label="Contact Phone (Optional)"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+1-555-0100"
        />
        <TextField
          label="Password (8+ characters)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Create a strong password"
        />
        <TextField
          label="Confirm Password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          placeholder="Re-enter password"
        />
        <ActionButton
          label={isPersonal ? 'Create Personal Driver Account' : 'Create Fleet Manager Account'}
          loading={loading}
          onPress={() => void (isPersonal ? handleRegisterPersonal() : handleRegisterFleet())}
        />
      </SurfaceCard>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: palette.textSecondary }]}>
          Already have an account?
        </Text>
        <Link href="/(auth)/login" asChild>
          <ActionButton label="Back to Sign In" variant="ghost" disabled={loading} onPress={() => {}} />
        </Link>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.xs,
    paddingTop: Spacing.sm,
  },
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  card: {
    gap: Spacing.md,
  },
  choiceCard: {
    gap: Spacing.sm,
  },
  noteCard: {
    gap: Spacing.xs,
  },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  choiceText: {
    flex: 1,
    gap: 4,
  },
  choiceTitle: {
    fontSize: Typography.body,
    fontWeight: '700',
  },
  choiceSub: {
    fontSize: Typography.caption,
    lineHeight: 18,
  },
  footer: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingBottom: Spacing.lg,
  },
  footerText: {
    fontSize: Typography.bodySm,
    textAlign: 'center',
  },
});
