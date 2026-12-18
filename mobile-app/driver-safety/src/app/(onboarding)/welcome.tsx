import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BrandLogo } from '../../components/brand/BrandLogo';
import { GuardLine } from '../../components/brand/GuardLine';
import { ActionButton } from '../../components/ui/ActionButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Spacing, Type, Typography } from '../../theme/tokens';

export default function OnboardingWelcome() {
  const router = useRouter();
  const { palette } = useCalmTheme();

  return (
    <ScreenContainer>
      <View style={styles.hero}>
        <BrandLogo variant="stacked" width={180} />
        <GuardLine />
        <Text style={[styles.title, { color: palette.textPrimary }]}>Safer trips, quieter cabin</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Calm alertness monitoring for drivers and fleets.
        </Text>
      </View>

      <SurfaceCard style={styles.listCard}>
        <FeatureRow
          icon="eye-outline"
          title="Drowsiness & gaze"
          detail="Eye closure and off-road posture in real time."
        />
        <FeatureRow
          icon="volume-high-outline"
          title="Audio that cuts through"
          detail="Chimes and voice prompts even when muted."
        />
        <FeatureRow
          icon="cloud-offline-outline"
          title="Trip notes on this phone"
          detail="Notes stay on the device and sync when the connection returns."
        />
      </SurfaceCard>

      <SurfaceCard elevated>
        <View style={styles.disclaimerRow}>
          <Ionicons name="information-circle-outline" size={22} color={palette.statusCaution} />
          <Text style={[styles.disclaimerTitle, { color: palette.textPrimary }]}>Assistance only</Text>
        </View>
        <Text style={[styles.disclaimerBody, { color: palette.textSecondary }]}>
          DriveGuard does not prevent accidents or replace attentive driving. Never use your phone
          while moving.
        </Text>
      </SurfaceCard>

      <ActionButton
        label="Continue"
        onPress={() => router.push('/(onboarding)/permissions')}
      />
    </ScreenContainer>
  );
}

function FeatureRow({
  icon,
  title,
  detail,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
}) {
  const { palette } = useCalmTheme();
  return (
    <View style={styles.featureRow}>
      <Ionicons name={icon} size={24} color={palette.accentPrimary} style={styles.featureIcon} />
      <View style={styles.featureText}>
        <Text style={[styles.featureTitle, { color: palette.textPrimary }]}>{title}</Text>
        <Text style={[styles.featureDetail, { color: palette.textSecondary }]}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center',
    gap: Spacing.md,
    paddingTop: Spacing.lg,
  },
  title: {
    ...Type.titleMd,
    textAlign: 'center',
  },
  subtitle: {
    ...Type.body,
    textAlign: 'center',
    lineHeight: 22,
  },
  listCard: {
    gap: Spacing.lg,
  },
  featureRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'flex-start',
  },
  featureIcon: {
    marginTop: 2,
  },
  featureText: {
    flex: 1,
    gap: 2,
  },
  featureTitle: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: Typography.body,
  },
  featureDetail: {
    ...Type.bodySm,
    lineHeight: 20,
  },
  disclaimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  disclaimerTitle: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: Typography.body,
  },
  disclaimerBody: {
    ...Type.bodySm,
    lineHeight: 20,
  },
});
