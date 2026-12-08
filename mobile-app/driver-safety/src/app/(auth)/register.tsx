import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

export default function RegisterScreen() {
  const router = useRouter();
  const { auth } = useAppModules();
  const { palette } = useCalmTheme();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    setError('');
    if (name.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (!email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await auth.registerDriver({
        name: name.trim(),
        email: email.trim(),
        password,
        vehicleId: vehicleId.trim() || undefined,
      });
      router.replace('/(driver)/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Driver account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Create Driver Account</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Fleet Admin accounts are provisioned by your organization administrator.
        </Text>
      </View>

      {error ? (
        <SurfaceCard style={{ backgroundColor: palette.statusCriticalBg, borderColor: palette.statusCritical }}>
          <Text style={[styles.errorText, { color: palette.statusCritical }]}>{error}</Text>
        </SurfaceCard>
      ) : null}

      <SurfaceCard style={styles.card}>
        <TextField label="Full Name" value={name} onChangeText={setName} placeholder="Alex Mercer" />
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="driver@company.com"
        />
        <TextField
          label="Vehicle ID (Optional)"
          value={vehicleId}
          onChangeText={setVehicleId}
          autoCapitalize="characters"
          placeholder="e.g. TRK-402"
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
        <ActionButton label="Create Driver Account" loading={loading} onPress={() => void handleRegister()} />
      </SurfaceCard>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: palette.textSecondary }]}>Already registered?</Text>
        <Link href="/(auth)/login" asChild>
          <ActionButton label="Back to Sign In" variant="ghost" onPress={() => {}} />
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
  errorText: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  footerText: {
    fontSize: Typography.bodySm,
  },
});
