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

export default function AdminProfileScreen() {
  const router = useRouter();
  const { session, auth } = useAppModules();
  const { palette } = useCalmTheme();

  const [name, setName] = useState(session?.account.name ?? '');
  const [phone, setPhone] = useState(session?.account.phone ?? '');
  const [newEmail, setNewEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [emailStep, setEmailStep] = useState<'idle' | 'code'>('idle');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setError('');
    setMessage('');
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await auth.updateProfile({ name: name.trim(), phone: phone.trim() });
      setMessage('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestEmail = async () => {
    setError('');
    setMessage('');
    if (!newEmail.includes('@')) {
      setError('Enter a valid email.');
      return;
    }
    setSaving(true);
    try {
      await auth.requestEmailChange(newEmail.trim());
      setEmailStep('code');
      setMessage('Code sent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start email change.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmEmail = async () => {
    setError('');
    setMessage('');
    setSaving(true);
    try {
      await auth.confirmEmailChange(emailCode.trim());
      setEmailStep('idle');
      setNewEmail('');
      setEmailCode('');
      setMessage('Email updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to confirm.');
    } finally {
      setSaving(false);
    }
  };

  const handlePassword = async () => {
    setError('');
    setMessage('');
    if (!currentPassword || newPassword.length < 8) {
      setError('Enter current and new 8+ character password.');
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
      <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
      <Text style={[styles.title, { color: palette.textPrimary }]}>Profile</Text>
      <Text style={[styles.sub, { color: palette.textSecondary }]} numberOfLines={1}>
        {session?.account.email}
      </Text>

      {error ? (
        <SurfaceCard style={{ backgroundColor: palette.statusCriticalBg, borderColor: palette.statusCritical }}>
          <Text style={{ color: palette.statusCritical }}>{error}</Text>
        </SurfaceCard>
      ) : null}
      {message ? (
        <SurfaceCard style={{ backgroundColor: palette.statusSafeBg, borderColor: palette.statusSafe }}>
          <Text style={{ color: palette.statusSafe }}>{message}</Text>
        </SurfaceCard>
      ) : null}

      <SurfaceCard style={styles.card}>
        <TextField label="Name" value={name} onChangeText={setName} />
        <TextField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <ActionButton label="Save" loading={saving} onPress={() => void handleSave()} />
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <Text style={[styles.section, { color: palette.textPrimary }]}>Change email</Text>
        {emailStep === 'idle' ? (
          <>
            <TextField
              label="New email"
              value={newEmail}
              onChangeText={setNewEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <ActionButton
              label="Send code"
              variant="secondary"
              loading={saving}
              onPress={() => void handleRequestEmail()}
            />
          </>
        ) : (
          <>
            <TextField
              label="Code"
              value={emailCode}
              onChangeText={setEmailCode}
              keyboardType="number-pad"
              maxLength={6}
            />
            <ActionButton label="Confirm" loading={saving} onPress={() => void handleConfirmEmail()} />
          </>
        )}
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <Text style={[styles.section, { color: palette.textPrimary }]}>Password</Text>
        <TextField label="Current" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry />
        <TextField label="New" value={newPassword} onChangeText={setNewPassword} secureTextEntry />
        <ActionButton
          label="Update password"
          variant="secondary"
          loading={saving}
          onPress={() => void handlePassword()}
        />
      </SurfaceCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: Typography.titleLg, fontWeight: '700' },
  sub: { fontSize: Typography.bodySm, marginBottom: Spacing.xs },
  section: { fontSize: Typography.subtitle, fontWeight: '700' },
  card: { gap: Spacing.md },
});
