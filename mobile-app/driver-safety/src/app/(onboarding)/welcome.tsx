import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

export default function OnboardingWelcome() {
  const router = useRouter();
  const { palette } = useCalmTheme();

  return (
    <ScreenContainer>
      <View style={styles.hero}>
        <View style={[styles.iconBox, { backgroundColor: palette.bgElevated }]}>
          <Ionicons name="shield-checkmark-outline" size={40} color={palette.accentPrimary} />
        </View>
        <Text style={[styles.title, { color: palette.textPrimary }]}>DriveGuard AI</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          Calm, distraction-free alertness monitoring for safer trips and responsive fleet oversight.
        </Text>
      </View>

      <SurfaceCard style={styles.listCard}>
        <FeatureRow
          icon="eye-outline"
          title="Drowsiness & Gaze Alerts"
          detail="Detects prolonged eye closure and off-road head posture in real time."
        />
        <FeatureRow
          icon="volume-high-outline"
          title="Unmissable Audio Warnings"
          detail="Plays distinct chimes and voice prompts even when your phone is muted."
        />
        <FeatureRow
          icon="cloud-offline-outline"
          title="Works Offline in Dead Zones"
          detail="Monitors locally without internet and syncs trip summaries automatically."
        />
      </SurfaceCard>

      <SurfaceCard elevated>
        <View style={styles.disclaimerRow}>
          <Ionicons name="information-circle-outline" size={22} color={palette.statusCaution} />
          <Text style={[styles.disclaimerTitle, { color: palette.textPrimary }]}>
            Safety Assistance Notice
          </Text>
        </View>
        <Text style={[styles.disclaimerBody, { color: palette.textSecondary }]}>
          DriveGuard AI is a driving assistance tool and does not prevent accidents, replace attentive driving, or provide medical advice. Never interact with your phone while the vehicle is moving.
        </Text>
      </SurfaceCard>

      <ActionButton
        label="Continue to Permissions"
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
    gap: Spacing.sm,
    paddingTop: Spacing.lg,
  },
  iconBox: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: Typography.body,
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
    fontSize: Typography.body,
    fontWeight: '600',
  },
  featureDetail: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  disclaimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  disclaimerTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
  disclaimerBody: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
});
