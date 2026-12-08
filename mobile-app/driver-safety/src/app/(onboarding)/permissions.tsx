import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { CURRENT_BIOMETRIC_POLICY_VERSION } from '../../domain/defaults';
import { useAppModules } from '../../modules/appContainer';
import type { PermissionStatus } from '../../seams/devicePlatform';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

export default function OnboardingPermissions() {
  const router = useRouter();
  const { platform, auth } = useAppModules();
  const { palette } = useCalmTheme();

  const [cameraPerm, setCameraPerm] = useState<PermissionStatus>('undetermined');
  const [notifPerm, setNotifPerm] = useState<PermissionStatus>('undetermined');
  const [consentChecked, setConsentChecked] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void Promise.all([platform.getCameraPermission(), platform.getNotificationPermission()]).then(
      ([cam, notif]) => {
        setCameraPerm(cam);
        setNotifPerm(notif);
      },
    );
  }, [platform]);

  const handleRequestCamera = async () => {
    const next = await platform.requestCameraPermission();
    setCameraPerm(next);
  };

  const handleRequestNotifications = async () => {
    const next = await platform.requestNotificationPermission();
    setNotifPerm(next);
  };

  const handleFinish = async () => {
    if (!consentChecked) return;
    setSaving(true);
    try {
      await auth.recordConsent({
        policyVersion: CURRENT_BIOMETRIC_POLICY_VERSION,
        consentType: 'biometric_camera',
        acceptedAt: new Date().toISOString(),
        accepted: true,
      });
      await auth.markOnboardingCompleted();
      router.replace('/(auth)/login');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Permissions & Privacy</Text>
        <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
          DriveGuard AI requests only the permissions required for safe in-vehicle monitoring.
        </Text>
      </View>

      <SurfaceCard style={styles.card}>
        <View style={styles.permHeader}>
          <View style={styles.permTitleRow}>
            <Ionicons name="videocam-outline" size={22} color={palette.accentPrimary} />
            <Text style={[styles.permTitle, { color: palette.textPrimary }]}>Front Camera</Text>
          </View>
          <StatusBadge
            label={cameraPerm === 'granted' ? 'Granted' : cameraPerm === 'denied' ? 'Denied' : 'Needed'}
            tone={cameraPerm === 'granted' ? 'safe' : cameraPerm === 'denied' ? 'critical' : 'neutral'}
          />
        </View>
        <Text style={[styles.permBody, { color: palette.textSecondary }]}>
          Used strictly while Drive Mode is open in the foreground to measure eye closure and head posture. Video is processed on-device by default and never recorded or saved. Microphone access is never requested.
        </Text>
        {cameraPerm === 'denied' ? (
          <ActionButton
            label="Open OS Settings to Enable Camera"
            variant="secondary"
            onPress={() => void platform.openAppSettings()}
          />
        ) : cameraPerm !== 'granted' ? (
          <ActionButton label="Allow Camera Access" variant="secondary" onPress={() => void handleRequestCamera()} />
        ) : null}
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <View style={styles.permHeader}>
          <View style={styles.permTitleRow}>
            <Ionicons name="notifications-outline" size={22} color={palette.accentPrimary} />
            <Text style={[styles.permTitle, { color: palette.textPrimary }]}>Notifications</Text>
          </View>
          <StatusBadge
            label={notifPerm === 'granted' ? 'Granted' : notifPerm === 'denied' ? 'Denied' : 'Recommended'}
            tone={notifPerm === 'granted' ? 'safe' : notifPerm === 'denied' ? 'caution' : 'neutral'}
          />
        </View>
        <Text style={[styles.permBody, { color: palette.textSecondary }]}>
          Alerts Drivers immediately if Drive Mode is paused by leaving the app, and delivers critical Safety Alerts to Fleet Admins.
        </Text>
        {notifPerm === 'denied' ? (
          <ActionButton
            label="Open OS Settings for Notifications"
            variant="secondary"
            onPress={() => void platform.openAppSettings()}
          />
        ) : notifPerm !== 'granted' ? (
          <ActionButton
            label="Allow Notifications"
            variant="secondary"
            onPress={() => void handleRequestNotifications()}
          />
        ) : null}
      </SurfaceCard>

      <SurfaceCard elevated>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consentChecked }}
          onPress={() => setConsentChecked((prev) => !prev)}
          style={styles.consentRow}
        >
          <Ionicons
            name={consentChecked ? 'checkbox' : 'square-outline'}
            size={26}
            color={consentChecked ? palette.accentPrimary : palette.textSecondary}
          />
          <Text style={[styles.consentText, { color: palette.textPrimary }]}>
            I consent to DriveGuard AI analyzing facial landmarks (eye openness and head angle) during Drive Mode to detect fatigue and distraction, and storing numeric safety metrics and Safety Alerts for my Trip log.
          </Text>
        </Pressable>
      </SurfaceCard>

      <ActionButton
        label="Agree & Continue to Sign In"
        disabled={!consentChecked}
        loading={saving}
        onPress={() => void handleFinish()}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.xs,
  },
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: Typography.body,
    lineHeight: 22,
  },
  card: {
    gap: Spacing.md,
  },
  permHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  permTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  permTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
  permBody: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  consentRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    alignItems: 'flex-start',
  },
  consentText: {
    flex: 1,
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
});
