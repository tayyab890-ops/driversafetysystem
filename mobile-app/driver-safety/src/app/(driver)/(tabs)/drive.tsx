import { Ionicons } from '@expo/vector-icons';
import { CameraView } from 'expo-camera';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { HoldToConfirmButton } from '../../../components/ui/HoldToConfirmButton';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import { TextField } from '../../../components/ui/TextField';
import {
  DEFAULT_DRIVER_PREFERENCES,
  DEFAULT_FLEET_POLICY_BOUNDS,
} from '../../../domain/defaults';
import type {
  DriverPreferences,
  InferenceSnapshot,
  Trip,
} from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import type { PermissionStatus } from '../../../seams/devicePlatform';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Radii, Spacing, TouchTargets, Typography } from '../../../theme/tokens';

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export default function DriveModeScreen() {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const {
    session,
    auth,
    transport,
    platform,
    inference,
    syncQueue,
    audio,
    entitlement,
  } = useAppModules();
  const { palette, setDriveOledActive } = useCalmTheme();

  const [phase, setPhase] = useState<'pretrip' | 'driving' | 'summary'>('pretrip');
  const [cameraPerm, setCameraPerm] = useState<PermissionStatus>('undetermined');
  const [prefs, setPrefs] = useState<DriverPreferences>(DEFAULT_DRIVER_PREFERENCES);
  const [vehicleInput, setVehicleInput] = useState(session?.account.vehicleId ?? 'Primary Vehicle');
  const [optInMileage, setOptInMileage] = useState(false);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [completedTrip, setCompletedTrip] = useState<Trip | null>(null);
  const [snapshot, setSnapshot] = useState<InferenceSnapshot>(() => inference.getSnapshot());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [pipExpanded, setPipExpanded] = useState(true);
  const [audioOnlyDim, setAudioOnlyDim] = useState(false);
  const [showParkedTelemetry, setShowParkedTelemetry] = useState(false);
  const [quotaError, setQuotaError] = useState('');
  const [isOffline, setIsOffline] = useState(false);

  const activeTripRef = useRef<Trip | null>(null);
  const snapshotRef = useRef<InferenceSnapshot>(snapshot);
  const mileageDeltaRef = useRef(0);
  const lastTelemetrySaveRef = useRef(0);
  const lastServerCaptureRef = useRef(0);
  const cameraRef = useRef<CameraView | null>(null);
  const captureInFlightRef = useRef(false);

  useEffect(() => {
    activeTripRef.current = activeTrip;
    snapshotRef.current = snapshot;
  }, [activeTrip, snapshot]);

  // Load camera permission & persisted preferences
  useEffect(() => {
    void platform.getCameraPermission().then(setCameraPerm);
    void platform.isOnline().then((online) => setIsOffline(!online));
    void auth
      .authenticatedCall((tok) => transport.getDriverPreferences(tok))
      .then((loaded) => {
        setPrefs(loaded);
        setOptInMileage(loaded.optInMileage);
        audio.configure({
          voicePromptsEnabled: loaded.voicePromptsEnabled,
          chimeVolume: loaded.chimeVolume,
          hapticsEnabled: loaded.hapticsEnabled,
        });
      })
      .catch(() => {});
  }, [auth, transport, platform, audio]);

  // Manage OLED theme + Wake Lock + AppState foreground-only camera pause
  useEffect(() => {
    if (phase !== 'driving') {
      setDriveOledActive(false);
      void platform.setWakeLock(false);
      return;
    }

    setDriveOledActive(true);
    void platform.setWakeLock(true);

    const unsubAppState = platform.subscribeAppState((next) => {
      if (next !== 'active' && activeTripRef.current && !snapshotRef.current.isPaused) {
        inference.pause();
        void audio.stopAll();
        void syncQueue.pauseTrip(activeTripRef.current.clientUuid);
        void platform.sendLocalNotification(
          'DriveGuard Paused',
          'Monitoring paused because you left Drive Mode. Return to the app to resume protection.',
          true,
        );
      }
    });

    return () => {
      unsubAppState();
      setDriveOledActive(false);
      void platform.setWakeLock(false);
      void audio.stopAll();
    };
  }, [phase, setDriveOledActive, platform, inference, audio, syncQueue]);

  // Elapsed drive timer
  useEffect(() => {
    if (phase !== 'driving' || snapshot.isPaused) return;
    const id = setInterval(() => setElapsedSec((prev) => prev + 1), 1000);
    return () => clearInterval(id);
  }, [phase, snapshot.isPaused]);

  // Opt-in GPS mileage tracker during active driving
  useEffect(() => {
    if (phase !== 'driving' || snapshot.isPaused || !optInMileage) return;
    return platform.subscribeLocationMileage((delta) => {
      mileageDeltaRef.current += delta;
    });
  }, [phase, snapshot.isPaused, optInMileage, platform]);

  // Camera capture & telemetry persistence while Drive Mode is active
  useEffect(() => {
    if (phase !== 'driving' || snapshot.isPaused) return;

    const timer = setInterval(() => {
      const now = Date.now();
      if (snapshotRef.current.mode === 'server') {
        if (
          cameraRef.current &&
          !captureInFlightRef.current &&
          now - lastServerCaptureRef.current >= 330
        ) {
          lastServerCaptureRef.current = now;
          captureInFlightRef.current = true;
          void cameraRef.current
            .takePictureAsync({ base64: true, quality: 0.35, skipProcessing: true })
            .then((photo) => {
              if (photo?.base64) {
                inference.pushEncodedFrame(photo.base64);
              }
            })
            .catch(() => {})
            .finally(() => {
              captureInFlightRef.current = false;
            });
        }
      } else {
        inference.ingestFrame({
          timestampMs: now,
          faceDetected: true,
          faceConfidence: 0.96,
          ear: 0.275,
          mar: 0.17,
          yaw: 0,
          pitch: 0,
          roll: 0,
        });
      }

      if (activeTripRef.current && now - lastTelemetrySaveRef.current >= 1000) {
        lastTelemetrySaveRef.current = now;
        const delta = mileageDeltaRef.current;
        mileageDeltaRef.current = 0;
        const snap = snapshotRef.current;
        void syncQueue.recordTelemetry(
          activeTripRef.current.clientUuid,
          {
            timestamp: new Date(now).toISOString(),
            safetyScore: snap.safetyScore,
            ear: snap.ear,
            yaw: snap.yaw,
            pitch: snap.pitch,
            faceDetected: snap.faceDetected,
            mileageDelta: delta,
          },
          snap.safetyState,
        );
      }
    }, 100);

    return () => clearInterval(timer);
  }, [phase, snapshot.isPaused, inference, syncQueue]);

  const handleToggleMileage = async () => {
    if (!optInMileage) {
      const perm = await platform.requestLocationPermission();
      if (perm !== 'granted') {
        setQuotaError('Location permission is optional and was not granted. Mileage stays disabled.');
        return;
      }
    }
    setOptInMileage((v) => !v);
  };

  const handleStartDrive = async () => {
    setQuotaError('');
    const perm = cameraPerm === 'granted' ? 'granted' : await platform.requestCameraPermission();
    setCameraPerm(perm);
    if (perm !== 'granted') {
      setQuotaError('Camera permission is required to start Drive Mode.');
      return;
    }

    const eligibility = await entitlement.canStartTrip();
    if (!eligibility.allowed) {
      setQuotaError(eligibility.reason ?? 'Free tier trip allowance reached.');
      return;
    }

    const bounds = await auth
      .authenticatedCall((tok) => transport.getFleetPolicyBounds(tok))
      .catch(() => DEFAULT_FLEET_POLICY_BOUNDS);

    const trip = await syncQueue.startTrip({ vehicle: vehicleInput });
    setActiveTrip(trip);
    setElapsedSec(0);
    setAudioOnlyDim(false);
    setShowParkedTelemetry(false);

    await inference.start(bounds, { ...prefs, optInMileage }, {
      onSnapshot: setSnapshot,
      onAlert: (ev) => {
        void audio.trigger({ category: ev.category, severity: ev.severity });
        if (activeTripRef.current) {
          void syncQueue.recordAlert(activeTripRef.current.clientUuid, {
            category: ev.category,
            title: ev.title,
            description: ev.description,
            severity: ev.severity,
            confidence: ev.confidence,
            metadata: ev.metadata,
          });
        }
      },
      onAlertCleared: (category) => {
        void audio.clear(category);
      },
    });

    setPhase('driving');
  };

  const handlePauseResume = async () => {
    if (!activeTrip) return;
    if (snapshot.isPaused) {
      inference.resume();
      await syncQueue.resumeTrip(activeTrip.clientUuid);
    } else {
      inference.pause();
      await audio.stopAll();
      await syncQueue.pauseTrip(activeTrip.clientUuid);
    }
  };

  const handleEndDrive = useCallback(async () => {
    await audio.stopAll();
    const finalScore = snapshotRef.current.safetyScore;
    await inference.stop();
    if (activeTripRef.current) {
      const finished = await syncQueue.endTrip(activeTripRef.current.clientUuid, finalScore);
      setCompletedTrip(finished);
    }
    setActiveTrip(null);
    setPhase('summary');
  }, [audio, inference, syncQueue]);

  if (phase === 'pretrip') {
    return (
      <ScreenContainer>
        <View style={styles.header}>
          <Text style={[styles.title, { color: palette.textPrimary }]}>Pre-Trip Setup</Text>
          <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
            Mount your phone securely, verify framing, and test audio before driving.
          </Text>
        </View>

        {quotaError ? (
          <SurfaceCard style={{ backgroundColor: palette.statusCautionBg, borderColor: palette.statusCaution }}>
            <Text style={[styles.noticeText, { color: palette.statusCaution }]}>{quotaError}</Text>
          </SurfaceCard>
        ) : null}

        <SurfaceCard style={styles.previewCard}>
          {cameraPerm === 'granted' ? (
            <View style={styles.pretripCameraBox}>
              <CameraView style={styles.cameraFill} facing="front" mirror />
              <View style={styles.framingGuide}>
                <Text style={styles.framingLabel}>Center your face inside frame</Text>
              </View>
            </View>
          ) : (
            <View style={styles.permBox}>
              <Ionicons name="videocam-off-outline" size={32} color={palette.textSecondary} />
              <Text style={[styles.permText, { color: palette.textSecondary }]}>
                Camera permission is required for Drive Mode.
              </Text>
              <ActionButton
                label={cameraPerm === 'denied' ? 'Open OS Settings' : 'Grant Camera Access'}
                variant="secondary"
                onPress={() =>
                  void (cameraPerm === 'denied'
                    ? platform.openAppSettings()
                    : platform.requestCameraPermission().then(setCameraPerm))
                }
              />
            </View>
          )}
        </SurfaceCard>

        <SurfaceCard style={styles.setupCard}>
          <TextField
            label="Vehicle Identifier"
            value={vehicleInput}
            onChangeText={setVehicleInput}
            placeholder="e.g. TRK-402"
          />

          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: optInMileage }}
            onPress={() => void handleToggleMileage()}
            style={styles.switchRow}
          >
            <View style={styles.switchText}>
              <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                GPS Mileage Tracking (Optional)
              </Text>
              <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                Measures Trip distance while Drive Mode is open.
              </Text>
            </View>
            <StatusBadge
              label={optInMileage ? 'Enabled' : 'Off'}
              tone={optInMileage ? 'safe' : 'neutral'}
            />
          </Pressable>

          <ActionButton
            label="Test Alert Chime"
            variant="secondary"
            onPress={() => void audio.testChime()}
          />
        </SurfaceCard>

        <ActionButton
          label="Start Drive Mode"
          largeDrive
          onPress={() => void handleStartDrive()}
        />
      </ScreenContainer>
    );
  }

  if (phase === 'summary') {
    return (
      <ScreenContainer>
        <View style={styles.header}>
          <Text style={[styles.title, { color: palette.textPrimary }]}>Trip Completed</Text>
          <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
            {completedTrip?.syncStatus === 'synced'
              ? 'Trip summary synced to your history.'
              : 'Saved locally and queued to sync when online.'}
          </Text>
        </View>

        <SurfaceCard style={styles.summaryCard}>
          <Text style={[styles.summaryScore, { color: palette.accentPrimary }]}>
            {completedTrip?.safetyScore ?? 100} / 100
          </Text>
          <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
            {completedTrip?.vehicle} • {completedTrip?.durationMinutes ?? 1} min •{' '}
            {(completedTrip?.mileage ?? 0).toFixed(1)} mi • {completedTrip?.alertCount ?? 0} alerts
          </Text>
        </SurfaceCard>

        <ActionButton label="Prepare Another Trip" onPress={() => setPhase('pretrip')} />
      </ScreenContainer>
    );
  }

  // Automotive OLED Drive Mode
  const haloColor =
    snapshot.safetyState === 'critical'
      ? palette.statusCritical
      : snapshot.safetyState === 'warning' || snapshot.safetyState === 'caution'
        ? palette.statusCaution
        : palette.statusSafe;

  return (
    <ScreenContainer scrollable={false} contentStyle={styles.driveRoot}>
      <View style={styles.driveTopBar}>
        <View style={styles.driveBadgeRow}>
          <StatusBadge
            label={isOffline ? 'Offline Local Mode' : snapshot.mode === 'server' ? 'Server Mode' : 'On-Device'}
            tone={isOffline ? 'caution' : 'safe'}
          />
          {snapshot.thermalThrottled ? (
            <StatusBadge label={`Thermal ${snapshot.targetFps} FPS`} tone="caution" />
          ) : null}
        </View>
        <Text style={[styles.timerText, { color: palette.textPrimary }]}>
          {formatDuration(elapsedSec)}
        </Text>
      </View>

      <View style={[styles.driveMain, isLandscape && styles.driveMainLandscape]}>
        <View style={[styles.haloCard, { borderColor: haloColor, backgroundColor: palette.bgSurface }]}>
          <View style={[styles.haloRing, { borderColor: haloColor }]}>
            <Text style={[styles.haloScore, { color: haloColor }]}>{snapshot.safetyScore}</Text>
          </View>
          <Text style={[styles.haloHeadline, { color: palette.textPrimary }]}>
            {snapshot.statusHeadline}
          </Text>
          <Text style={[styles.haloDetail, { color: palette.textSecondary }]}>
            {snapshot.statusDetail}
          </Text>
        </View>

        {!audioOnlyDim && pipExpanded ? (
          <View style={[styles.pipBox, isLandscape && styles.pipBoxLandscape, { borderColor: palette.borderHairline }]}>
            <CameraView ref={cameraRef} style={styles.cameraFill} facing="front" mirror />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Minimize camera preview"
              onPress={() => setPipExpanded(false)}
              style={[styles.pipToggle, { backgroundColor: palette.bgSurface }]}
            >
              <Ionicons name="contract-outline" size={18} color={palette.textPrimary} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.pipHiddenWrapper}>
            {snapshot.mode === 'server' ? (
              <CameraView ref={cameraRef} style={styles.cameraHidden} facing="front" mirror />
            ) : null}
            <ActionButton
              label={audioOnlyDim ? 'Exit Audio-Only Dim' : 'Show Camera Preview'}
              variant="secondary"
              onPress={() => {
                setAudioOnlyDim(false);
                setPipExpanded(true);
              }}
            />
          </View>
        )}
      </View>

      <View style={styles.driveControls}>
        <View style={styles.secondaryDriveRow}>
          <ActionButton
            label={snapshot.isPaused ? 'Resume' : 'Pause'}
            variant="secondary"
            largeDrive
            onPress={() => void handlePauseResume()}
            style={styles.flexBtn}
          />
          <ActionButton
            label={audioOnlyDim ? 'Full Display' : 'Audio-Only Dim'}
            variant="secondary"
            largeDrive
            onPress={() => setAudioOnlyDim((v) => !v)}
            style={styles.flexBtn}
          />
        </View>

        {snapshot.isPaused ? (
          <ActionButton
            label="Inspect Parked Telemetry Details"
            variant="ghost"
            onPress={() => setShowParkedTelemetry(true)}
          />
        ) : null}

        <HoldToConfirmButton
          label="Hold 1.5s to End Trip"
          onConfirm={() => void handleEndDrive()}
        />
      </View>

      <Modal visible={showParkedTelemetry} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <SurfaceCard style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
              Parked Telemetry Details
            </Text>
            <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
              Eye Openness (EAR): {snapshot.ear.toFixed(3)} ({snapshot.eyeStatus})
            </Text>
            <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
              Head Yaw / Pitch: {snapshot.yaw.toFixed(1)}° / {snapshot.pitch.toFixed(1)}° ({snapshot.headPose})
            </Text>
            <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
              Target Rate: {snapshot.targetFps} FPS • Mode: {snapshot.mode}
            </Text>
            <ActionButton
              label="Recalibrate Baseline"
              variant="secondary"
              onPress={() => {
                inference.recalibrate();
                setShowParkedTelemetry(false);
              }}
            />
            <ActionButton label="Close" onPress={() => setShowParkedTelemetry(false)} />
          </SurfaceCard>
        </View>
      </Modal>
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
    fontSize: Typography.bodySm,
    lineHeight: 20,
  },
  noticeText: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
  },
  previewCard: {
    padding: 0,
    overflow: 'hidden',
  },
  pretripCameraBox: {
    height: 240,
    position: 'relative',
  },
  cameraFill: {
    flex: 1,
  },
  framingGuide: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  framingLabel: {
    color: '#FFFFFF',
    fontSize: Typography.caption,
    fontWeight: '600',
  },
  permBox: {
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  permText: {
    fontSize: Typography.bodySm,
    textAlign: 'center',
  },
  setupCard: {
    gap: Spacing.md,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: TouchTargets.standardMinHeight,
    gap: Spacing.md,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: Typography.body,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: Typography.bodySm,
  },
  summaryCard: {
    alignItems: 'center',
    gap: Spacing.sm,
  },
  summaryScore: {
    fontSize: 38,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  driveRoot: {
    justifyContent: 'space-between',
  },
  driveTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  driveBadgeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  timerText: {
    fontSize: Typography.titleMd,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  driveMain: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  driveMainLandscape: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  haloCard: {
    flex: 1,
    borderWidth: 2,
    borderRadius: Radii.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  haloRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloScore: {
    fontSize: Typography.driveHero,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  haloHeadline: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
    textAlign: 'center',
  },
  haloDetail: {
    fontSize: Typography.body,
    textAlign: 'center',
  },
  pipBox: {
    height: 150,
    borderRadius: Radii.md,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  pipBoxLandscape: {
    width: 210,
    height: '85%',
  },
  pipHiddenWrapper: {
    position: 'relative',
  },
  cameraHidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  pipToggle: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driveControls: {
    gap: Spacing.md,
  },
  secondaryDriveRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  flexBtn: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
    padding: Spacing.lg,
  },
  modalCard: {
    gap: Spacing.md,
  },
  modalTitle: {
    fontSize: Typography.titleMd,
    fontWeight: '700',
  },
});
