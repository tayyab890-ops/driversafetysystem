import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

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
      setError('Enter both your email and password.');
      return;
    }
    setLoading(true);
    try {
      const session = await auth.signInWithPassword(email.trim(), password);
      router.replace(session.account.role === 'admin' ? '/(admin)/(tabs)' : '/(driver)/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Check your credentials and network.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <View style={[styles.brandBadge, { backgroundColor: palette.bgElevated, borderColor: palette.borderHairline }]}>
          <Ionicons name="shield-checkmark" size={22} color={palette.accentPrimary} />
          <Text style={[styles.brandText, { color: palette.textPrimary }]}>DriveGuard AI</Text>
        </View>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Sign In</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Sign in with Personal Driver, Fleet Manager, or enrolled Fleet Driver credentials. Your workspace opens by role.
        </Text>
      </View>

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
          placeholder="Enter your password"
        />
        <ActionButton
          label="Sign In"
          loading={loading}
          onPress={() => void handlePasswordLogin()}
        />
        <Link href="/(auth)/forgot-password" asChild>
          <ActionButton label="Forgot Password?" variant="ghost" disabled={loading} onPress={() => {}} />
        </Link>
      </SurfaceCard>

      <SurfaceCard style={styles.infoCard}>
        <View style={styles.infoRow}>
          <Ionicons name="people-outline" size={20} color={palette.accentPrimary} />
          <View style={styles.infoTextWrap}>
            <Text style={[styles.infoTitle, { color: palette.textPrimary }]}>Fleet Drivers</Text>
            <Text style={[styles.infoSub, { color: palette.textSecondary }]}>
              If your Fleet Manager enrolled you, sign in with the email and temporary password they sent.
            </Text>
          </View>
        </View>
      </SurfaceCard>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: palette.textSecondary }]}>
          New to DriveGuard?
        </Text>
        <Link href="/(auth)/register" asChild>
          <ActionButton
            label="Create Account — Personal or Fleet"
            variant="secondary"
            disabled={loading}
            onPress={() => {}}
          />
        </Link>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.xs,
    paddingTop: Spacing.md,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  brandText: {
    fontSize: Typography.caption,
    fontWeight: '700',
  },
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  formCard: {
    gap: Spacing.md,
  },
  infoCard: {
    gap: Spacing.sm,
  },
  infoRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'flex-start',
  },
  infoTextWrap: {
    flex: 1,
    gap: 2,
  },
  infoTitle: {
    fontSize: Typography.bodySm,
    fontWeight: '700',
  },
  infoSub: {
    fontSize: Typography.caption,
    lineHeight: 18,
  },
  footer: {
    alignItems: 'stretch',
    gap: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
  footerText: {
    fontSize: Typography.bodySm,
    textAlign: 'center',
  },
});
