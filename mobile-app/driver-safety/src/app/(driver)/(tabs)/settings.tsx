import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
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
  const [plan, setPlan] = useState<PlanEntitlement | null>(null);
  const [consent, setConsent] = useState<ConsentRecord | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    void Promise.all([
      auth.authenticatedCall((tok) => transport.getDriverPreferences(tok)).catch(() => DEFAULT_DRIVER_PREFERENCES),
      auth.authenticatedCall((tok) => transport.getFleetPolicyBounds(tok)).catch(() => DEFAULT_FLEET_POLICY_BOUNDS),
      entitlement.getEntitlement(),
      auth.getStoredConsent(),
    ]).then(([loadedPrefs, loadedBounds, loadedPlan, storedConsent]) => {
      setPrefs(loadedPrefs);
      setBounds(loadedBounds);
      setPlan(loadedPlan);
      setConsent(storedConsent);
      setAutoNightEnabled(loadedPrefs.autoNightMode);
    });
  }, [auth, transport, entitlement, setAutoNightEnabled]);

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
    setStatusMessage('');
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
      setStatusMessage('Preferences saved and applied.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer>
      <Text style={[styles.title, { color: palette.textPrimary }]}>Settings</Text>

      {statusMessage ? (
        <SurfaceCard style={{ backgroundColor: palette.statusSafeBg, borderColor: palette.statusSafe }}>
          <Text style={[styles.msgText, { color: palette.statusSafe }]}>{statusMessage}</Text>
        </SurfaceCard>
      ) : null}

      <SurfaceCard style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Plan Entitlement</Text>
          <StatusBadge
            label={plan?.tier === 'pro' ? 'Fleet Pro' : 'Free Tier'}
            tone={plan?.tier === 'pro' ? 'safe' : 'accent'}
          />
        </View>
        <Text style={[styles.bodySub, { color: palette.textSecondary }]}>
          {plan?.statusLabel ?? 'Loading plan status...'}
        </Text>
        <Text style={[styles.caption, { color: palette.textSecondary }]}>
          Organization fleet plans are managed externally on the DriveGuard Web Portal.
        </Text>
      </SurfaceCard>

      <SurfaceCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>Detection Sensitivity</Text>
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
          <Text style={[styles.linkText, { color: palette.accentPrimary }]}>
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
              Drowsy: {prefs.thresholds.drowsyMs} ms • Microsleep: {prefs.thresholds.microsleepMs} ms • Distraction:{' '}
              {prefs.thresholds.distractionMs} ms
            </Text>
          </View>
        ) : null}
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
          label="Sign Out"
          variant="secondary"
          onPress={() => void auth.signOut().then(() => router.replace('/(auth)/login'))}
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
  msgText: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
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
