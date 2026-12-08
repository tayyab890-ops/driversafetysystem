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

export default function DriverProfileScreen() {
  const router = useRouter();
  const { session, auth, transport } = useAppModules();
  const { palette } = useCalmTheme();

  const [name, setName] = useState(session?.account.name ?? '');
  const [vehicleId, setVehicleId] = useState(session?.account.vehicleId ?? '');
  const [phone, setPhone] = useState(session?.account.phone ?? '');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSaveProfile = async () => {
    setError('');
    setMessage('');
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const updated = await auth.authenticatedCall((tok) =>
        transport.updateDriverProfile(tok, {
          name: name.trim(),
          vehicleId: vehicleId.trim(),
          phone: phone.trim(),
        }),
      );
      await auth.updateCachedAccount(updated);
      setMessage('Profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    setError('');
    setMessage('');
    if (!currentPassword || newPassword.length < 8) {
      setError('Enter your current password and a new 8+ character password.');
      return;
    }
    setSaving(true);
    try {
      await auth.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Password updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
      </View>

      <Text style={[styles.title, { color: palette.textPrimary }]}>Profile & Password</Text>

      {error ? (
        <SurfaceCard style={{ backgroundColor: palette.statusCriticalBg, borderColor: palette.statusCritical }}>
          <Text style={[styles.msg, { color: palette.statusCritical }]}>{error}</Text>
        </SurfaceCard>
      ) : null}
      {message ? (
        <SurfaceCard style={{ backgroundColor: palette.statusSafeBg, borderColor: palette.statusSafe }}>
          <Text style={[styles.msg, { color: palette.statusSafe }]}>{message}</Text>
        </SurfaceCard>
      ) : null}

      <SurfaceCard style={styles.card}>
        <TextField label="Full Name" value={name} onChangeText={setName} />
        <TextField
          label="Assigned Vehicle ID"
          value={vehicleId}
          onChangeText={setVehicleId}
          autoCapitalize="characters"
        />
        <TextField
          label="Phone Number"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+1-555-0100"
        />
        <ActionButton label="Save Profile" loading={saving} onPress={() => void handleSaveProfile()} />
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Change Password</Text>
        <TextField
          label="Current Password"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
        />
        <TextField
          label="New Password (8+ characters)"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
        />
        <ActionButton
          label="Update Password"
          variant="secondary"
          loading={saving}
          onPress={() => void handleChangePassword()}
        />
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
  sectionTitle: {
    fontSize: Typography.subtitle,
    fontWeight: '700',
  },
  card: {
    gap: Spacing.md,
  },
  msg: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
  },
});
