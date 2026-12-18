import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { LegalLinks } from '../../../components/brand/LegalLinks';
import { ActionButton } from '../../../components/ui/ActionButton';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { NightHeroPanel } from '../../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import {
  DEFAULT_DRIVER_PREFERENCES,
  DEFAULT_FLEET_POLICY_BOUNDS,
  SENSITIVITY_PRESETS,
  clampThresholdsToPolicy,
} from '../../../domain/defaults';
import type {
  AiEngineConfig,
  ConsentRecord,
  DriverPreferences,
  FleetPolicyBounds,
  PlanEntitlement,
  SensitivityPreset,
} from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Spacing, Typography } from '../../../theme/tokens';

export default function DriverSettingsScreen() {
  const router = useRouter();
  const { auth, transport, audio, entitlement } = useAppModules();
  const { palette, setAutoNightEnabled } = useCalmTheme();

  const [prefs, setPrefs] = useState<DriverPreferences>(DEFAULT_DRIVER_PREFERENCES);
  const [bounds, setBounds] = useState<FleetPolicyBounds>(DEFAULT_FLEET_POLICY_BOUNDS);
  const [platformEngine, setPlatformEngine] = useState<AiEngineConfig | null>(null);
  const [plan, setPlan] = useState<PlanEntitlement | null>(null);
  const [consent, setConsent] = useState<ConsentRecord | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const [loadedPrefs, loadedBounds, loadedPlan, storedConsent, loadedEngine] = await Promise.all([
        auth.authenticatedCall((tok) => transport.getDriverPreferences(tok)),
        auth.authenticatedCall((tok) => transport.getFleetPolicyBounds(tok)),
        entitlement.getEntitlement(),
        auth.getStoredConsent(),
        auth.authenticatedCall((tok) => transport.getAiEngineConfig(tok)).catch(() => null),
      ]);
      setPrefs(loadedPrefs);
      setBounds(loadedBounds);
      setPlatformEngine(loadedEngine);
      setPlan(loadedPlan);
      setConsent(storedConsent);
      setAutoNightEnabled(loadedPrefs.autoNightMode);
    } catch (err) {
      setPlatformEngine(null);
      setErrorMessage(
        err instanceof Error
          ? `Using cached defaults: ${err.message}`
          : 'Unable to fetch settings from server. Showing local defaults.',
      );
    } finally {
      setLoading(false);
    }
  }, [auth, transport, entitlement, setAutoNightEnabled]);

  useFocusEffect(
    useCallback(() => {
      void loadSettings();
    }, [loadSettings]),
  );

  const handleSelectPreset = (nextPreset: Exclude<SensitivityPreset, 'custom'>) => {
    const clamped = clampThresholdsToPolicy(SENSITIVITY_PRESETS[nextPreset], bounds);
    setPrefs((prev) => ({ ...prev, preset: nextPreset, thresholds: clamped }));
  };

  const adjustEar = (delta: number) => {
    setPrefs((prev) => {
      const clamped = clampThresholdsToPolicy(
        { ...prev.thresholds, earThreshold: Number((prev.thresholds.earThreshold + delta).toFixed(2)) },
        bounds,
      );
      return { ...prev, preset: 'custom', thresholds: clamped };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSuccessMessage('');
    setErrorMessage('');
    try {
      const clamped = clampThresholdsToPolicy(prefs.thresholds, bounds);
      const next: DriverPreferences = { ...prefs, thresholds: clamped };
      const saved = await auth.authenticatedCall((tok) =>
        transport.saveDriverPreferences(tok, next),
      );
      setPrefs(saved);
      audio.configure({
        voicePromptsEnabled: saved.voicePromptsEnabled,
        chimeVolume: saved.chimeVolume,
        hapticsEnabled: saved.hapticsEnabled,
      });
      setAutoNightEnabled(saved.autoNightMode);
      setSuccessMessage('Preferences saved and applied.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setErrorMessage('');
    try {
      await auth.signOut();
      router.replace('/(auth)/login');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sign out failed.');
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <ScreenContainer>
      <NightHeroPanel tone="dusk">
        <Text style={styles.titleHero}>Settings</Text>
      </NightHeroPanel>

      {errorMessage ? (
        <ErrorBanner
          message={errorMessage}
          tone="error"
          onRetry={() => void loadSettings()}
          onDismiss={() => setErrorMessage('')}
        />
      ) : null}

      {successMessage ? (
        <ErrorBanner
          message={successMessage}
          tone="success"
          onDismiss={() => setSuccessMessage('')}
        />
      ) : null}

      {loading ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator color={palette.accentPrimary} />
          <Text style={[styles.caption, { color: palette.textSecondary }]}>Loading preferences...</Text>
        </SurfaceCard>
      ) : null}

      <SurfaceCard style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Plan Entitlement</Text>
          <StatusBadge
            label={
              plan?.accountMode === 'personal' || plan?.orgType === 'personal'
                ? plan?.tier === 'pro'
                  ? 'Personal Pro'
                  : 'Personal Free'
                : plan?.tier === 'pro'
                  ? 'Fleet Pro'
                  : 'Fleet Free'
            }
            tone={plan?.tier === 'pro' ? 'safe' : 'accent'}
          />
        </View>
        <Text style={[styles.bodySub, { color: palette.textSecondary }]}>
          {plan?.statusLabel ?? 'Loading plan status...'}
        </Text>
        {plan?.accountMode === 'personal' || plan?.orgType === 'personal' ? (
          <Text style={[styles.caption, { color: palette.textSecondary }]}>
            {plan.tier === 'pro'
              ? 'Unlimited trips on Personal Pro. Plans are unlocked via the DriveGuard Web Portal.'
              : `Trip allowance: ${plan.freeTripsUsed} of ${plan.freeTripsLimit} used. Unlock Personal Pro on the Web Portal for unlimited trips.`}
          </Text>
        ) : (
          <Text style={[styles.caption, { color: palette.textSecondary }]}>
            Fleet driver seats and plan upgrades are managed by your organization on the DriveGuard Web Portal.
            {typeof plan?.maxDrivers === 'number'
              ? ` Seats in use: ${plan.driversUsed ?? 0}/${plan.maxDrivers}.`
              : ''}
          </Text>
        )}
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Detection Sensitivity</Text>
        {platformEngine ? (
          <View style={styles.advancedBox}>
            <Text style={[styles.bodySub, { color: palette.textSecondary }]}>
              Live thresholds come from the DriveGuard platform. Phone and weapon object detection run on
              the server camera stream (not on-device). This phone applies face rules while a drive is
              running. Driver presets stay on the account as the offline fallback.
            </Text>
            <Text style={[styles.caption, { color: palette.textSecondary }]}>
              EAR {platformEngine.thresholds.earDrowsinessThreshold.toFixed(3)} • Yawn MAR{' '}
              {platformEngine.thresholds.marYawnThreshold.toFixed(2)} • Pitch{' '}
              {platformEngine.thresholds.headPitchDownwardThreshold.toFixed(1)}° • Yaw{' '}
              {platformEngine.thresholds.headYawOffroadThreshold.toFixed(1)}°
            </Text>
            <Text style={[styles.caption, { color: palette.textSecondary }]}>
              Drowsiness {platformEngine.modules.drowsinessEnabled ? 'on' : 'off'} • Distraction{' '}
              {platformEngine.modules.distractionEnabled ? 'on' : 'off'} • Phone{' '}
              {platformEngine.modules.phoneDetectionEnabled ? 'on' : 'off'} • Weapon{' '}
              {platformEngine.modules.weaponDetectionEnabled ? 'on' : 'off'} • Accident{' '}
              {platformEngine.modules.accidentDetectionEnabled ? 'on' : 'off'}
            </Text>
          </View>
        ) : (
          <>
            <Text style={[styles.caption, { color: palette.textSecondary }]}>
              Offline fallback. These presets apply only when the platform config cannot be loaded.
            </Text>
            <SegmentedControl<Exclude<SensitivityPreset, 'custom'>>
              value={prefs.preset === 'custom' ? 'balanced' : prefs.preset}
              onChange={handleSelectPreset}
              options={[
                { value: 'strict', label: 'Strict' },
                { value: 'balanced', label: 'Balanced' },
                { value: 'relaxed', label: 'Relaxed' },
              ]}
            />

            <Pressable onPress={() => setShowAdvanced((v) => !v)} style={styles.disclosure}>
              <Text style={[styles.linkText, { color: palette.textPrimary }]}>
                {showAdvanced ? 'Hide Fleet-Bounded Thresholds' : 'Adjust Thresholds (Fleet Bounded)'}
              </Text>
            </Pressable>

            {showAdvanced ? (
              <View style={styles.advancedBox}>
                <Text style={[styles.bodySub, { color: palette.textSecondary }]}>
                  Eye Closure EAR Threshold: {prefs.thresholds.earThreshold.toFixed(2)} (Lower = Relaxed{' '}
                  {bounds.minEarThreshold.toFixed(2)} • Higher = Strict {bounds.maxEarThreshold.toFixed(2)})
                </Text>
                <View style={styles.stepRow}>
                  <ActionButton
                    label="More Relaxed (-0.01)"
                    variant="secondary"
                    onPress={() => adjustEar(-0.01)}
                    style={styles.stepBtn}
                  />
                  <ActionButton
                    label="More Strict (+0.01)"
                    variant="secondary"
                    onPress={() => adjustEar(0.01)}
                    style={styles.stepBtn}
                  />
                </View>
                <Text style={[styles.caption, { color: palette.textSecondary }]}>
                  Drowsy: {prefs.thresholds.drowsyMs} ms • Microsleep: {prefs.thresholds.microsleepMs} ms •
                  Distraction: {prefs.thresholds.distractionMs} ms
                </Text>
              </View>
            ) : null}
          </>
        )}
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Audio & Display</Text>

        <ToggleRow
          label="Spoken Voice Prompts"
          sub="Announce short verbal warnings with alert chimes."
          value={prefs.voicePromptsEnabled}
          onValueChange={(v) => setPrefs((p) => ({ ...p, voicePromptsEnabled: v }))}
        />
        <ToggleRow
          label="Haptic Vibrations"
          sub="Vibrate device alongside audio alerts."
          value={prefs.hapticsEnabled}
          onValueChange={(v) => setPrefs((p) => ({ ...p, hapticsEnabled: v }))}
        />
        <ToggleRow
          label="Auto Night Mode"
          sub="Switch to low-glare dark theme automatically at dusk."
          value={prefs.autoNightMode}
          onValueChange={(v) => setPrefs((p) => ({ ...p, autoNightMode: v }))}
        />

        <ActionButton label="Save Preferences" loading={saving} onPress={() => void handleSave()} />
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Privacy & Account</Text>
        <Text style={[styles.caption, { color: palette.textSecondary }]}>
          Biometric Consent: {consent?.accepted ? `Accepted (v${consent.policyVersion})` : 'Recorded on onboarding'}
        </Text>
        <ActionButton
          label="Edit Profile & Password"
          variant="secondary"
          onPress={() => router.push('/(driver)/profile')}
        />
        <ActionButton
          label="About"
          variant="secondary"
          onPress={() => router.push('/(driver)/about' as Href)}
        />
        <LegalLinks />
        <ActionButton
          label="Sign Out"
          variant="secondary"
          loading={signingOut}
          onPress={() => void handleSignOut()}
        />
        <ActionButton
          label="Delete Account Permanently"
          variant="danger"
          onPress={() => router.push('/(driver)/delete-account')}
        />
      </SurfaceCard>
    </ScreenContainer>
  );
}

function ToggleRow({
  label,
  sub,
  value,
  onValueChange,
}: {
  label: string;
  sub: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
}) {
  const { palette } = useCalmTheme();
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleText}>
        <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>{label}</Text>
        <Text style={[styles.caption, { color: palette.textSecondary }]}>{sub}</Text>
      </View>
      <Switch value={value} onValueChange={onValueChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  titleHero: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  card: {
    gap: Spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: Typography.subtitle,
    fontWeight: '700',
  },
  bodySub: {
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  caption: {
    fontSize: Typography.caption,
    lineHeight: 18,
  },
  disclosure: {
    minHeight: 44,
    justifyContent: 'center',
  },
  linkText: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
  },
  advancedBox: {
    gap: Spacing.sm,
  },
  stepRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  stepBtn: {
    flex: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    minHeight: 48,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
});
