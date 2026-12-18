import { Redirect } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../components/brand/BrandLogo';
import { GuardLine } from '../components/brand/GuardLine';
import { useAppModules } from '../modules/appContainer';
import { useCalmTheme } from '../theme/ThemeProvider';
import { Fonts, Spacing, Typography } from '../theme/tokens';

export default function IndexGate() {
  const { auth, session, hydrated } = useAppModules();
  const { palette } = useCalmTheme();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(false);

  useEffect(() => {
    void auth.hasCompletedOnboarding().then((done) => {
      setOnboardingDone(done);
      setOnboardingChecked(true);
    });
  }, [auth]);

  if (!hydrated || !onboardingChecked) {
    return (
      <View style={[styles.center, { backgroundColor: palette.bgCanvas }]}>
        <BrandLogo variant="icon" width={72} />
        <View style={styles.loader}>
          <GuardLine mode="loading" />
        </View>
        <Text style={[styles.loadingText, { color: palette.textSecondary }]}>Loading</Text>
      </View>
    );
  }

  if (!onboardingDone) {
    return <Redirect href="/(onboarding)/welcome" />;
  }

  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  if (session.account.role === 'admin') {
    return <Redirect href="/(admin)/(tabs)" />;
  }

  return <Redirect href="/(driver)/(tabs)" />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  loader: {
    width: 160,
  },
  loadingText: {
    fontFamily: Fonts.bodyMedium,
    fontSize: Typography.body,
  },
});
