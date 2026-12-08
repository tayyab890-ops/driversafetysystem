import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

export default function EnrollDriverScreen() {
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleEnroll = async () => {
    setError('');
    if (name.trim().length < 2 || !email.includes('@')) {
      setError('Enter a valid Driver name and email address.');
      return;
    }
    setSaving(true);
    try {
      await fleet.enrollDriver({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        vehicle: vehicle.trim() || undefined,
      });
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to enroll Driver.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <ActionButton label="Cancel" variant="ghost" onPress={() => router.back()} />
      </View>

      <Text style={[styles.title, { color: palette.textPrimary }]}>Enroll Driver</Text>
      <Text style={[styles.sub, { color: palette.textSecondary }]}>
        Add a Driver to your fleet directory with vehicle and contact phone details.
      </Text>

      {error ? (
        <SurfaceCard style={{ backgroundColor: palette.statusCriticalBg, borderColor: palette.statusCritical }}>
          <Text style={[styles.err, { color: palette.statusCritical }]}>{error}</Text>
        </SurfaceCard>
      ) : null}

      <SurfaceCard style={styles.card}>
        <TextField label="Full Name" value={name} onChangeText={setName} placeholder="Jordan Vance" />
        <TextField
          label="Fleet Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="jordan@company.com"
        />
        <TextField
          label="Phone Number"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+1-555-0177"
        />
        <TextField
          label="Vehicle ID"
          value={vehicle}
          onChangeText={setVehicle}
          autoCapitalize="characters"
          placeholder="TRK-770"
        />
        <ActionButton label="Enroll Driver" loading={saving} onPress={() => void handleEnroll()} />
      </SurfaceCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
  },
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  sub: {
    fontSize: Typography.bodySm,
  },
  err: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
  },
  card: {
    gap: Spacing.md,
  },
});
