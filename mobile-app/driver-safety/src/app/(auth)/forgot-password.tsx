import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { NightHeroPanel } from '../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Type } from '../../theme/tokens';

const RESEND_SECONDS = 45;

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { auth } = useAppModules();
  const { palette } = useCalmTheme();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'verify' | 'done'>('request');
  const [hint, setHint] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleRequestCode = async () => {
    setError('');
    if (!email.includes('@')) {
      setError('Enter a valid email.');
      return;
    }
    setLoading(true);
    try {
      const res = await auth.requestPasswordReset(email.trim());
      setHint(res.emailSent === false ? 'If email isn’t configured, check server logs for the code.' : 'Check your inbox.');
      setStep('verify');
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    setLoading(true);
    setError('');
    try {
      await auth.resendOtp(email.trim(), 'password_reset');
      setCooldown(RESEND_SECONDS);
      setHint('New code sent.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteReset = async () => {
    setError('');
    if (code.trim().length < 4 || newPassword.length < 8) {
      setError('Enter the code and a new 8+ character password.');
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
      <NightHeroPanel tone="dusk" contentStyle={styles.header}>
        <Text style={styles.title}>Reset password</Text>
        <Text style={styles.subtitle}>
          {step === 'request' ? 'We’ll email a 6-digit code.' : step === 'verify' ? hint : 'You can sign in now.'}
        </Text>
      </NightHeroPanel>

      {error ? (
        <SurfaceCard style={{ backgroundColor: palette.statusCriticalBg, borderColor: palette.statusCritical }}>
          <Text style={[styles.msgText, { color: palette.statusCritical }]}>{error}</Text>
        </SurfaceCard>
      ) : null}

      {step === 'request' ? (
        <SurfaceCard style={styles.card}>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@company.com"
          />
          <ActionButton label="Send code" loading={loading} onPress={() => void handleRequestCode()} />
        </SurfaceCard>
      ) : step === 'verify' ? (
        <SurfaceCard style={styles.card}>
          <TextField
            label="6-digit code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            placeholder="000000"
            maxLength={6}
          />
          <TextField
            label="New password"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="8+ characters"
          />
          <ActionButton label="Update password" loading={loading} onPress={() => void handleCompleteReset()} />
          <ActionButton
            label={cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            variant="ghost"
            disabled={loading || cooldown > 0}
            onPress={() => void handleResend()}
          />
        </SurfaceCard>
      ) : (
        <SurfaceCard style={styles.card}>
          <Text style={[styles.doneTitle, { color: palette.statusSafe }]}>Password updated</Text>
          <ActionButton label="Sign in" onPress={() => router.replace('/(auth)/login')} />
        </SurfaceCard>
      )}

      <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.xs,
  },
  title: {
    ...Type.titleLg,
    color: '#FFFFFF',
  },
  subtitle: {
    ...Type.bodySm,
    color: 'rgba(255,255,255,0.72)',
  },
  card: {
    gap: Spacing.md,
  },
  msgText: {
    ...Type.bodySm,
    lineHeight: 20,
  },
  doneTitle: {
    ...Type.titleMd,
  },
});
