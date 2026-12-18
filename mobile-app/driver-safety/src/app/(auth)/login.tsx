import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../../components/brand/BrandLogo';
import { GuardLine } from '../../components/brand/GuardLine';
import { LegalLinks } from '../../components/brand/LegalLinks';
import { ActionButton } from '../../components/ui/ActionButton';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { NightHeroPanel } from '../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { TransportHttpError } from '../../seams/backendTransport';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Type } from '../../theme/tokens';

export default function LoginScreen() {
  const router = useRouter();
  const { auth } = useAppModules();
  const { palette } = useCalmTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handlePasswordLogin = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Enter email and password.');
      return;
    }
    setLoading(true);
    try {
      const session = await auth.signInWithPassword(email.trim(), password);
      router.replace(session.account.role === 'admin' ? '/(admin)/(tabs)' : '/(driver)/(tabs)');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      if (
        (err instanceof TransportHttpError && err.status === 403 && /not verified/i.test(msg)) ||
        /not verified/i.test(msg)
      ) {
        router.push({
          pathname: '/(auth)/verify-email',
          params: { email: email.trim().toLowerCase() },
        });
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <NightHeroPanel tone="night" contentStyle={styles.header}>
        <BrandLogo variant="stacked" width={168} onDarkSurface />
        <GuardLine />
        <Text style={styles.title}>Sign in</Text>
        <Text style={styles.subtitle}>Personal, Fleet Manager, or enrolled driver.</Text>
      </NightHeroPanel>

      {error ? <ErrorBanner message={error} tone="error" onDismiss={() => setError('')} /> : null}

      <SurfaceCard style={styles.formCard}>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          placeholder="you@email.com"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          placeholder="Password"
        />
        <ActionButton label="Sign in" loading={loading} onPress={() => void handlePasswordLogin()} />
        <Link href="/(auth)/forgot-password" asChild>
          <ActionButton label="Forgot password?" variant="ghost" disabled={loading} onPress={() => {}} />
        </Link>
      </SurfaceCard>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: palette.textSecondary }]}>New here?</Text>
        <Link href="/(auth)/register" asChild>
          <ActionButton label="Create account" variant="secondary" disabled={loading} onPress={() => {}} />
        </Link>
        <LegalLinks />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    gap: Spacing.md,
  },
  title: {
    ...Type.titleLg,
    textAlign: 'center',
    color: '#FFFFFF',
  },
  subtitle: {
    ...Type.bodySm,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.72)',
  },
  formCard: {
    gap: Spacing.md,
  },
  footer: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingBottom: Spacing.lg,
  },
  footerText: {
    ...Type.bodySm,
  },
});
