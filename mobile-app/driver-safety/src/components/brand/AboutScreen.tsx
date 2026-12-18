import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Spacing, Typography } from '../../theme/tokens';
import { ActionButton } from '../ui/ActionButton';
import { NightHeroPanel } from '../ui/NightHeroPanel';
import { ScreenContainer } from '../ui/ScreenContainer';
import { SurfaceCard } from '../ui/SurfaceCard';
import { BrandLogo } from './BrandLogo';
import { GuardLine } from './GuardLine';
import { LegalLinks } from './LegalLinks';

export function AboutScreen() {
  const router = useRouter();
  const { palette } = useCalmTheme();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <ScreenContainer>
      <NightHeroPanel tone="dusk" contentStyle={styles.header}>
        <BrandLogo variant="stacked" width={180} onDarkSurface />
        <GuardLine />
        <Text style={styles.title}>About</Text>
        <Text style={styles.version}>Version {version}</Text>
      </NightHeroPanel>
      <SurfaceCard>
        <Text style={[styles.body, { color: palette.textSecondary }]}>
          DriveGuard AI monitors fatigue and distraction during a trip and shows alerts to the driver
          and the fleet manager. It does not replace attentive driving.
        </Text>
      </SurfaceCard>
      <LegalLinks />
      <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.md,
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: Fonts.headingBold,
    fontSize: Typography.titleLg,
    color: '#FFFFFF',
  },
  version: {
    fontFamily: Fonts.body,
    fontSize: Typography.body,
    color: 'rgba(255,255,255,0.7)',
  },
  body: {
    fontFamily: Fonts.body,
    fontSize: Typography.body,
    lineHeight: 24,
  },
});
