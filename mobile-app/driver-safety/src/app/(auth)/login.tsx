import * as AppleAuthentication from 'expo-apple-authentication';
import { Link, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

export default function LoginScreen() {
  const router = useRouter();
  const { auth } = useAppModules();
  const { palette, isDark } = useCalmTheme();

  const [email, setEmail] = useState('driver@driveguard.ai');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    void auth.isAppleSignInAvailable().then(setAppleAvailable);
  }, [auth]);

  const routeAfterAuth = (role: 'driver' | 'admin') => {
    router.replace(role === 'admin' ? '/(admin)/(tabs)' : '/(driver)/(tabs)');
  };

  const handlePasswordLogin = async () => {
    setError('');
    if (!email.trim() || !password) {
      setError('Enter both your email and password.');
      return;
    }
    setLoading(true);
    try {
      const session = await auth.signInWithPassword(email.trim(), password);
      routeAfterAuth(session.account.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const session = await auth.signInWithGoogle();
      routeAfterAuth(session.account.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAppleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const session = await auth.signInWithApple();
      routeAfterAuth(session.account.role);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Apple sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Sign In</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Access your Driver safety workspace or Fleet Admin console.
        </Text>
      </View>

      {error ? (
        <SurfaceCard style={{ backgroundColor: palette.statusCriticalBg, borderColor: palette.statusCritical }}>
          <Text style={[styles.errorText, { color: palette.statusCritical }]}>{error}</Text>
        </SurfaceCard>
      ) : null}

      <SurfaceCard style={styles.formCard}>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          placeholder="you@company.com"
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
          label="Sign In with Email"
          loading={loading}
          onPress={() => void handlePasswordLogin()}
        />
        <Link href="/(auth)/forgot-password" asChild>
          <ActionButton label="Forgot Password?" variant="ghost" onPress={() => { }} />
        </Link>
      </SurfaceCard>

      <View style={styles.dividerRow}>
        <View style={[styles.dividerLine, { backgroundColor: palette.borderHairline }]} />
        <Text style={[styles.dividerText, { color: palette.textSecondary }]}>or continue with</Text>
        <View style={[styles.dividerLine, { backgroundColor: palette.borderHairline }]} />
      </View>

      <View style={styles.oauthCol}>
        {Platform.OS === 'ios' && appleAvailable ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
            buttonStyle={
              isDark
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={12}
            style={styles.appleButton}
            onPress={() => void handleAppleLogin()}
          />
        ) : null}

        <ActionButton
          label="Continue with Google"
          variant="secondary"
          disabled={loading}
          onPress={() => void handleGoogleLogin()}
        />
      </View>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: palette.textSecondary }]}>New Driver?</Text>
        <Link href="/(auth)/register" asChild>
          <ActionButton label="Create Driver Account" variant="ghost" onPress={() => { }} />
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
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: Typography.body,
    lineHeight: 22,
  },
  formCard: {
    gap: Spacing.md,
  },
  errorText: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: Typography.bodySm,
  },
  oauthCol: {
    gap: Spacing.md,
  },
  appleButton: {
    width: '100%',
    height: 48,
  },
  footer: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingBottom: Spacing.lg,
  },
  footerText: {
    fontSize: Typography.bodySm,
  },
});
