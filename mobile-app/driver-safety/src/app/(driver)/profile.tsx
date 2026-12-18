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
  const { session, auth } = useAppModules();
  const { palette } = useCalmTheme();

  const isPersonal = session?.account.orgType === 'personal';
  const [name, setName] = useState(session?.account.name ?? '');
  const [phone, setPhone] = useState(session?.account.phone ?? '');
  const [vehicleId, setVehicleId] = useState(session?.account.vehicleId ?? '');

  const [newEmail, setNewEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [emailStep, setEmailStep] = useState<'idle' | 'code'>('idle');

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
      await auth.updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        vehicleId: isPersonal ? vehicleId.trim() : undefined,
      });
      setMessage('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestEmailChange = async () => {
    setError('');
    setMessage('');
    if (!newEmail.includes('@')) {
      setError('Enter a valid new email.');
      return;
    }
    setSaving(true);
    try {
      await auth.requestEmailChange(newEmail.trim());
      setEmailStep('code');
      setMessage('Code sent to new email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start email change.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmEmailChange = async () => {
    setError('');
    setMessage('');
    if (emailCode.trim().length < 4) {
      setError('Enter the verification code.');
      return;
    }
    setSaving(true);
    try {
      await auth.confirmEmailChange(emailCode.trim());
      setEmailStep('idle');
      setNewEmail('');
      setEmailCode('');
      setMessage('Email updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm email.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    setError('');
    setMessage('');
    if (!currentPassword || newPassword.length < 8) {
      setError('Enter current password and a new 8+ character password.');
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

      <Text style={[styles.title, { color: palette.textPrimary }]}>Profile</Text>
      <Text style={[styles.caption, { color: palette.textSecondary }]} numberOfLines={1}>
        {session?.account.email}
      </Text>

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
        <TextField label="Name" value={name} onChangeText={setName} />
        <TextField
          label="Phone"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+1-555-0100"
        />
        {isPersonal ? (
          <TextField
            label="Vehicle"
            value={vehicleId}
            onChangeText={setVehicleId}
            autoCapitalize="characters"
          />
        ) : (
          <View style={styles.readOnly}>
            <Text style={[styles.readLabel, { color: palette.textSecondary }]}>Assigned vehicle</Text>
            <Text style={[styles.readValue, { color: palette.textPrimary }]} numberOfLines={1}>
              {session?.account.vehicleId || 'Unassigned'}
            </Text>
          </View>
        )}
        <ActionButton label="Save" loading={saving} onPress={() => void handleSaveProfile()} />
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Change email</Text>
        {emailStep === 'idle' ? (
          <>
            <TextField
              label="New email"
              value={newEmail}
              onChangeText={setNewEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="new@email.com"
            />
            <ActionButton
              label="Send code"
              variant="secondary"
              loading={saving}
              onPress={() => void handleRequestEmailChange()}
            />
          </>
        ) : (
          <>
            <Text style={[styles.msg, { color: palette.textSecondary }]} numberOfLines={1}>
              Code sent to {newEmail}
            </Text>
            <TextField
              label="6-digit code"
              value={emailCode}
              onChangeText={setEmailCode}
              keyboardType="number-pad"
              placeholder="000000"
              maxLength={6}
            />
            <ActionButton
              label="Confirm email"
              loading={saving}
              onPress={() => void handleConfirmEmailChange()}
            />
            <ActionButton
              label="Cancel"
              variant="ghost"
              onPress={() => {
                setEmailStep('idle');
                setEmailCode('');
              }}
            />
          </>
        )}
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Password</Text>
        <TextField
          label="Current"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
        />
        <TextField
          label="New"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          placeholder="8+ characters"
        />
        <ActionButton
          label="Update password"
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
  caption: {
    fontSize: Typography.bodySm,
    marginBottom: Spacing.xs,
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
  },
  readOnly: {
    gap: 4,
  },
  readLabel: {
    fontSize: Typography.caption,
    fontWeight: '600',
  },
  readValue: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
});
