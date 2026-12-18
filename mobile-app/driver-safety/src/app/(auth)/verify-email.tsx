import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { NightHeroPanel } from '../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Type } from '../../theme/tokens';

const RESEND_SECONDS = 45;

export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; role?: string }>();
  const { auth } = useAppModules();
  const { palette } = useCalmTheme();

  const email = String(params.email ?? '').trim().toLowerCase();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleVerify = async () => {
    setError('');
    if (!email.includes('@')) {
      setError('Missing email. Go back and sign up again.');
      return;
    }
    if (code.trim().length < 4) {
      setError('Enter the 6-digit code.');
      return;
    }
    setLoading(true);
    try {
      const session = await auth.verifyEmail(email, code.trim());
      router.replace(session.account.role === 'admin' ? '/(admin)/(tabs)' : '/(driver)/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || !email) return;
    setError('');
    setLoading(true);
    try {
      await auth.resendOtp(email, 'signup_verify');
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <NightHeroPanel tone="dusk" contentStyle={styles.header}>
        <Text style={styles.title}>Verify email</Text>
        <Text style={styles.sub} numberOfLines={2}>
          Code sent to {email || 'your inbox'}
        </Text>
      </NightHeroPanel>

      {error ? <ErrorBanner message={error} tone="error" onDismiss={() => setError('')} /> : null}

      <SurfaceCard style={styles.card}>
        <TextField
          label="6-digit code"
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          placeholder="000000"
          maxLength={6}
        />
        <ActionButton label="Verify" loading={loading} onPress={() => void handleVerify()} />
        <ActionButton
          label={cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
          variant="ghost"
          disabled={loading || cooldown > 0}
          onPress={() => void handleResend()}
        />
      </SurfaceCard>

      <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.xs,
  },
  title: {
    color: '#FFFFFF',
    ...Type.titleLg,
  },
  sub: {
    ...Type.bodySm,
    color: 'rgba(255,255,255,0.72)',
  },
  card: {
    gap: Spacing.md,
  },
});
