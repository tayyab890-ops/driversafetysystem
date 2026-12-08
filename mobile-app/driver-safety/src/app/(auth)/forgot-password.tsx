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

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { auth } = useAppModules();
  const { palette } = useCalmTheme();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'verify' | 'done'>('request');
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequestCode = async () => {
    setError('');
    if (!email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const msg = await auth.requestPasswordReset(email.trim());
      setStatusMessage(msg);
      setStep('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset code.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteReset = async () => {
    setError('');
    if (code.trim().length < 4 || newPassword.length < 8) {
      setError('Enter the verification code and an 8+ character password.');
      return;
    }
    setLoading(true);
    try {
      await auth.completePasswordReset(email.trim(), code.trim(), newPassword);
      setStep('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Reset Password</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Request a verification code to reset your password securely.
        </Text>
      </View>

      {error ? (
        <SurfaceCard style={{ backgroundColor: palette.statusCriticalBg, borderColor: palette.statusCritical }}>
          <Text style={[styles.msgText, { color: palette.statusCritical }]}>{error}</Text>
        </SurfaceCard>
      ) : null}

      {step === 'request' ? (
        <SurfaceCard style={styles.card}>
          <TextField
            label="Account Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@company.com"
          />
          <ActionButton label="Send Reset Code" loading={loading} onPress={() => void handleRequestCode()} />
        </SurfaceCard>
      ) : step === 'verify' ? (
        <SurfaceCard style={styles.card}>
          <Text style={[styles.msgText, { color: palette.textSecondary }]}>{statusMessage}</Text>
          <TextField
            label="Verification Code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            placeholder="6-digit code"
          />
          <TextField
            label="New Password (8+ characters)"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="Enter new password"
          />
          <ActionButton label="Update Password" loading={loading} onPress={() => void handleCompleteReset()} />
        </SurfaceCard>
      ) : (
        <SurfaceCard style={styles.card}>
          <Text style={[styles.doneTitle, { color: palette.statusSafe }]}>Password Updated</Text>
          <Text style={[styles.msgText, { color: palette.textSecondary }]}>
            You can now sign in with your new password.
          </Text>
          <ActionButton label="Return to Sign In" onPress={() => router.replace('/(auth)/login')} />
        </SurfaceCard>
      )}

      <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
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
  },
  card: {
    gap: Spacing.md,
  },
  msgText: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  doneTitle: {
    fontSize: Typography.titleMd,
    fontWeight: '700',
  },
});
