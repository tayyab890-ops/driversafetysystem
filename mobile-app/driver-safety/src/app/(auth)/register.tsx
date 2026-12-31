import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../../components/brand/BrandLogo';
import { GuardLine } from '../../components/brand/GuardLine';
import { ActionButton } from '../../components/ui/ActionButton';
import { ErrorBanner } from '../../components/ui/ErrorBanner';
import { NightHeroPanel } from '../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Spacing, Type, Typography } from '../../theme/tokens';

type RegisterMode = 'choose' | 'personal' | 'fleet';

export default function RegisterScreen() {
  const router = useRouter();
  const { auth } = useAppModules();
  const { palette } = useCalmTheme();

  const [mode, setMode] = useState<RegisterMode>('choose');
  const [organizationName, setOrganizationName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const resetForm = () => {
    setOrganizationName('');
    setName('');
    setEmail('');
    setPhone('');
    setVehicleId('');
    setPassword('');
    setConfirmPassword('');
    setError('');
  };

  const validateShared = (): string | null => {
    if (name.trim().length < 2) return 'Enter your full name.';
    if (!email.includes('@')) return 'Enter a valid email.';
    if (password.length < 8) return 'Password must be at least 8 characters.';
    if (password !== confirmPassword) return 'Passwords do not match.';
    return null;
  };

  const goVerify = (verifiedEmail: string, role: 'driver' | 'admin') => {
    router.replace({
      pathname: '/(auth)/verify-email',
      params: { email: verifiedEmail, role },
    });
  };

  const handleRegisterPersonal = async () => {
    setError('');
    const shared = validateShared();
    if (shared) {
      setError(shared);
      return;
    }
    setLoading(true);
    try {
      const pending = await auth.registerPersonalDriver({
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || undefined,
        vehicleId: vehicleId.trim() || undefined,
      });
      goVerify(pending.email, 'driver');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterFleet = async () => {
    setError('');
    if (organizationName.trim().length < 2) {
      setError('Enter your company name.');
      return;
    }
    const shared = validateShared();
    if (shared) {
      setError(shared);
      return;
    }
    setLoading(true);
    try {
      const pending = await auth.registerFleetAdmin({
        organizationName: organizationName.trim(),
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
      });
      goVerify(pending.email, 'admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register.');
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'choose') {
    return (
      <ScreenContainer>
        <NightHeroPanel tone="dusk" contentStyle={styles.logoHeader}>
          <BrandLogo variant="stacked" width={168} onDarkSurface />
          <GuardLine />
          <Text style={[styles.heroTitle, styles.centeredText]}>Create account</Text>
          <Text style={[styles.heroSubtitle, styles.centeredText]}>
            Personal or Fleet — pick one path.
          </Text>
        </NightHeroPanel>

        <Pressable
          onPress={() => {
            resetForm();
            setMode('personal');
          }}
        >
          <SurfaceCard style={styles.choiceCard}>
            <View style={styles.choiceRow}>
              <Ionicons name="car-outline" size={24} color={palette.accentPrimary} />
              <View style={styles.choiceText}>
                <Text style={[styles.choiceTitle, { color: palette.textPrimary }]}>Personal Driver</Text>
                <Text style={[styles.choiceSub, { color: palette.textSecondary }]}>
                  Solo monitoring · 10 free trips
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.textSecondary} />
            </View>
          </SurfaceCard>
        </Pressable>

        <Pressable
          onPress={() => {
            resetForm();
            setMode('fleet');
          }}
        >
          <SurfaceCard style={styles.choiceCard}>
            <View style={styles.choiceRow}>
              <Ionicons name="people-outline" size={24} color={palette.accentPrimary} />
              <View style={styles.choiceText}>
                <Text style={[styles.choiceTitle, { color: palette.textPrimary }]}>Fleet Manager</Text>
                <Text style={[styles.choiceSub, { color: palette.textSecondary }]}>
                  Enroll drivers · 3 free seats
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.textSecondary} />
            </View>
          </SurfaceCard>
        </Pressable>

        <View style={styles.footer}>
          <Link href="/(auth)/login" asChild>
            <ActionButton label="Back to sign in" variant="ghost" onPress={() => {}} />
          </Link>
        </View>
      </ScreenContainer>
    );
  }

  const isPersonal = mode === 'personal';

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <ActionButton
          label="Change type"
          variant="ghost"
          disabled={loading}
          onPress={() => {
            resetForm();
            setMode('choose');
          }}
        />
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          {isPersonal ? 'Personal signup' : 'Fleet signup'}
        </Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          We’ll email a 6-digit code to verify.
        </Text>
      </View>

      {error ? (
        <View style={styles.errorWrap}>
          <ErrorBanner message={error} tone="error" onDismiss={() => setError('')} />
          {email.trim().includes('@') ? (
            <ActionButton
              label="Already signed up? Verify email"
              variant="ghost"
              onPress={() => goVerify(email.trim().toLowerCase(), isPersonal ? 'driver' : 'admin')}
            />
          ) : null}
        </View>
      ) : null}

      <SurfaceCard style={styles.card}>
        {!isPersonal ? (
          <TextField
            label="Company name"
            value={organizationName}
            onChangeText={setOrganizationName}
            placeholder="SafeHaul Logistics"
          />
        ) : null}
        <TextField label="Full name" value={name} onChangeText={setName} placeholder="Alex Mercer" />
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          placeholder="you@email.com"
        />
        {isPersonal ? (
          <TextField
            label="Vehicle (optional)"
            value={vehicleId}
            onChangeText={setVehicleId}
            autoCapitalize="characters"
            placeholder="MY-CAR-01"
          />
        ) : null}
        <TextField
          label="Phone (optional)"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+1-555-0100"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="8+ characters"
        />
        <TextField
          label="Confirm password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          placeholder="Re-enter"
        />
        <ActionButton
          label="Continue"
          loading={loading}
          onPress={() => void (isPersonal ? handleRegisterPersonal() : handleRegisterFleet())}
        />
      </SurfaceCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  logoHeader: {
    alignItems: 'center',
    gap: Spacing.md,
  },
  header: {
    gap: Spacing.md,
    paddingTop: Spacing.sm,
  },
  title: {
    ...Type.titleLg,
  },
  subtitle: {
    ...Type.bodySm,
    lineHeight: 20,
  },
  heroTitle: {
    ...Type.titleLg,
    color: '#FFFFFF',
  },
  heroSubtitle: {
    ...Type.bodySm,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.72)',
  },
  centeredText: {
    textAlign: 'center',
  },
  card: {
    gap: Spacing.md,
  },
  errorWrap: {
    gap: Spacing.xs,
  },
  choiceCard: {
    gap: Spacing.sm,
  },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  choiceText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  choiceTitle: {
    fontFamily: Fonts.heading,
    fontSize: Typography.body,
  },
  choiceSub: {
    ...Type.caption,
    lineHeight: 16,
  },
  footer: {
    alignItems: 'center',
    gap: Spacing.xs,
    paddingBottom: Spacing.lg,
  },
});
