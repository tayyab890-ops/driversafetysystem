import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Spacing, Typography } from '../../theme/tokens';
import { ActionButton } from '../ui/ActionButton';
import { ScreenContainer } from '../ui/ScreenContainer';
import { BrandLogo } from './BrandLogo';
import { GuardLine } from './GuardLine';
import { LegalLinks } from './LegalLinks';

export function AboutScreen() {
  const router = useRouter();
  const { palette } = useCalmTheme();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <BrandLogo variant="stacked" width={180} />
        <GuardLine />
        <Text style={[styles.title, { color: palette.textPrimary }]}>About</Text>
        <Text style={[styles.body, { color: palette.textSecondary }]}>Version {version}</Text>
      </View>
      <Text style={[styles.body, { color: palette.textSecondary }]}>
        DriveGuard AI monitors fatigue and distraction during a trip and shows alerts to the driver
        and the fleet manager. It does not replace attentive driving.
      </Text>
      <LegalLinks />
      <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.md,
    paddingTop: Spacing.md,
  },
  title: {
    fontFamily: Fonts.headingBold,
    fontSize: Typography.titleLg,
  },
  body: {
    fontFamily: Fonts.body,
    fontSize: Typography.body,
    lineHeight: 24,
  },
});
