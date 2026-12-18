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
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { HoldToConfirmButton } from '../../../components/ui/HoldToConfirmButton';
import { NightHeroPanel } from '../../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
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
import { Radii, Spacing, TouchTargets, Type, Typography } from '../../../theme/tokens';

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
  const assignedVehicle = session?.account.vehicleId?.trim() || 'Unassigned';
  const [optInMileage, setOptInMileage] = useState(false);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [completedTrip, setCompletedTrip] = useState<Trip | null>(null);
  const [snapshot, setSnapshot] = useState<InferenceSnapshot>(() => inference.getSnapshot());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [pipExpanded, setPipExpanded] = useState(true);
  const [audioOnlyDim, setAudioOnlyDim] = useState(false);
  const [showParkedTelemetry, setShowParkedTelemetry] = useState(false);
  const [actionError, setActionError] = useState('');
  const [isOffline, setIsOffline] = useState(false);

  const [startingDrive, setStartingDrive] = useState(false);
  const [pausingDrive, setPausingDrive] = useState(false);
  const [endingDrive, setEndingDrive] = useState(false);
  const [retryingConn, setRetryingConn] = useState(false);
  const [testingChime, setTestingChime] = useState(false);

  const activeTripRef = useRef<Trip | null>(null);
  const remoteSessionIdRef = useRef<string | undefined>(undefined);
  const snapshotRef = useRef<InferenceSnapshot>(snapshot);
  const mileageDeltaRef = useRef(0);
  const lastTelemetrySaveRef = useRef(0);
  const lastServerCaptureRef = useRef(0);
  const consecutiveCaptureErrorsRef = useRef(0);
  const cameraRef = useRef<CameraView | null>(null);
  const captureInFlightRef = useRef(false);

  useEffect(() => {
    activeTripRef.current = activeTrip;
    snapshotRef.current = snapshot;
  }, [activeTrip, snapshot]);

  useEffect(() => {
    if (phase !== 'driving') return;
    let cancelled = false;
    const pull = async () => {
      try {
        const online = await platform.isOnline();
        if (!online || cancelled) return;
        const cfg = await auth.authenticatedCall((tok) => transport.getAiEngineConfig(tok));
        if (!cancelled && cfg) inference.applyPlatformConfig(cfg);
      } catch {
        // Keep the last platform snapshot. A failed poll must not fall back mid-trip.
      }
    };
    const timer = setInterval(() => {
      void pull();
    }, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [phase, platform, auth, transport, inference]);

  // Real network reachability subscription + initial permissions & preferences
  useEffect(() => {
    void platform.getCameraPermission().then(setCameraPerm).catch(() => {});
    void platform.isOnline().then((online) => setIsOffline(!online)).catch(() => setIsOffline(true));

    const unsubNet = platform.subscribeNetworkState((online) => {
      setIsOffline(!online);
      if (phase === 'driving') {
        if (!online && snapshotRef.current.mode === 'server') {
          inference.reportExternalError(
            'Internet connection lost. Live server AI monitoring is paused until network returns.',
          );
        } else if (online && snapshotRef.current.mode === 'server' && snapshotRef.current.sensorStatus === 'error') {
          void inference.reconnectSource({ sessionId: remoteSessionIdRef.current }).catch(() => {});
        }
      }
    });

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

    return () => {
      unsubNet();
    };
  }, [auth, transport, platform, audio, inference, phase]);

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
        void audio.endSession();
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
      void audio.endSession();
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

  // Camera capture, stale-frame watchdog & verified telemetry persistence
  useEffect(() => {
    if (phase !== 'driving' || snapshot.isPaused) return;

    const timer = setInterval(() => {
      const now = Date.now();

      // Watchdog: flag frozen or silent server/camera stream instead of showing stale green score
      inference.checkStaleFrame(now, 6000);

      if (snapshotRef.current.mode === 'server') {
        if (
          cameraRef.current &&
          !captureInFlightRef.current &&
          snapshotRef.current.sensorStatus !== 'error' &&
          now - lastServerCaptureRef.current >= 330
        ) {
          lastServerCaptureRef.current = now;
          captureInFlightRef.current = true;
          void cameraRef.current
            .takePictureAsync({ base64: true, quality: 0.35, skipProcessing: true })
            .then((photo) => {
              consecutiveCaptureErrorsRef.current = 0;
              if (photo?.base64) {
                inference.pushEncodedFrame(photo.base64);
              }
            })
            .catch((err) => {
              consecutiveCaptureErrorsRef.current += 1;
              if (consecutiveCaptureErrorsRef.current >= 3) {
                const msg = err instanceof Error ? err.message : 'Camera capture failed.';
                inference.reportExternalError(`Camera frame capture error: ${msg}`);
              }
            })
            .finally(() => {
              captureInFlightRef.current = false;
            });
        }
      }

      // Only persist telemetry when a real verified safety score exists (never log fake scores on error)
      const snap = snapshotRef.current;
      if (
        activeTripRef.current &&
        snap.sensorStatus === 'active' &&
        snap.safetyScore !== null &&
        now - lastTelemetrySaveRef.current >= 1000
      ) {
        lastTelemetrySaveRef.current = now;
        const delta = mileageDeltaRef.current;
        mileageDeltaRef.current = 0;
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
    setActionError('');
    try {
      if (!optInMileage) {
        const perm = await platform.requestLocationPermission();
        if (perm !== 'granted') {
          setActionError('Location permission is optional and was not granted. Mileage stays disabled.');
          return;
        }
      }
      setOptInMileage((v) => !v);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update location permission.');
    }
  };

  const handleTestChime = async () => {
    setActionError('');
    setTestingChime(true);
    try {
      await audio.testChime();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to play test alert chime.');
    } finally {
      setTestingChime(false);
    }
  };

  const handleStartDrive = async () => {
    setActionError('');
    setStartingDrive(true);
    try {
      const perm = cameraPerm === 'granted' ? 'granted' : await platform.requestCameraPermission();
      setCameraPerm(perm);
      if (perm !== 'granted') {
        setActionError('Camera permission is required to start Drive Mode.');
        return;
      }

      const eligibility = await entitlement.canStartTrip();
      if (!eligibility.allowed) {
        setActionError(eligibility.reason ?? 'Free tier trip allowance reached.');
        return;
      }

      const online = await platform.isOnline();
      setIsOffline(!online);

      const bounds = online
        ? await auth
            .authenticatedCall((tok) => transport.getFleetPolicyBounds(tok))
            .catch(() => DEFAULT_FLEET_POLICY_BOUNDS)
        : DEFAULT_FLEET_POLICY_BOUNDS;
      const engineConfig = online
        ? await auth
            .authenticatedCall((tok) => transport.getAiEngineConfig(tok))
            .catch(() => null)
        : null;

      // Coordinate ONE canonical session ID when online so WS monitor & SyncQueue don't duplicate trips
      let remoteSessionId: string | undefined;
      if (online && transport.startRemoteSession) {
        try {
          const started = await auth.authenticatedCall((tok) =>
            transport.startRemoteSession!(tok, assignedVehicle === 'Unassigned' ? undefined : assignedVehicle),
          );
          remoteSessionId = started.sessionId;
        } catch (err) {
          // Allow trip to enter Drive Mode and transparently display connection error + Retry
          setActionError(
            err instanceof Error
              ? `Could not open remote session: ${err.message}`
              : 'Could not open remote session on server.',
          );
        }
      }
      remoteSessionIdRef.current = remoteSessionId;

      const trip = await syncQueue.startTrip({
        vehicle: assignedVehicle === 'Unassigned' ? 'Primary Vehicle' : assignedVehicle,
        remoteId: remoteSessionId,
      });
      setActiveTrip(trip);
      setElapsedSec(0);
      setAudioOnlyDim(false);
      setShowParkedTelemetry(false);
      consecutiveCaptureErrorsRef.current = 0;
      lastTelemetrySaveRef.current = 0;
      audio.beginSession();

      await inference.start(
        bounds,
        { ...prefs, optInMileage },
        {
          onSnapshot: (snap) => {
            setSnapshot(snap);
            if (
              activeTripRef.current &&
              snap.safetyScore != null &&
              Date.now() - lastTelemetrySaveRef.current > 4000
            ) {
              lastTelemetrySaveRef.current = Date.now();
              void syncQueue.updateTripScore(
                activeTripRef.current.clientUuid,
                snap.safetyScore,
                snap.safetyState,
              );
            }
          },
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
                alreadyPersistedOnServer:
                  snapshotRef.current.mode === 'server' && Boolean(remoteSessionIdRef.current),
              });
            }
          },
          onAlertCleared: (category) => {
            void audio.clear(category);
          },
        },
        { sessionId: remoteSessionId },
        engineConfig,
      );

      if (!online && inference.getSnapshot().mode === 'server') {
        inference.reportExternalError(
          'Device is offline. Server AI monitoring requires internet/Wi-Fi. Reconnect and tap Retry Connection.',
        );
      }

      setPhase('driving');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start Drive Mode.');
    } finally {
      setStartingDrive(false);
    }
  };

  const handleRetryConnection = async () => {
    setActionError('');
    setRetryingConn(true);
    try {
      const online = await platform.isOnline();
      setIsOffline(!online);
      if (!online) {
        inference.reportExternalError('Still offline. Connect to Wi-Fi or cellular data and try again.');
        return;
      }
      if (!remoteSessionIdRef.current && transport.startRemoteSession) {
        const started = await auth.authenticatedCall((tok) =>
          transport.startRemoteSession!(
            tok,
            assignedVehicle === 'Unassigned' ? undefined : assignedVehicle,
          ),
        );
        remoteSessionIdRef.current = started.sessionId;
      }
      consecutiveCaptureErrorsRef.current = 0;
      await inference.reconnectSource({ sessionId: remoteSessionIdRef.current });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Reconnection failed.';
      inference.reportExternalError(msg);
      setActionError(msg);
    } finally {
      setRetryingConn(false);
    }
  };

  const handlePauseResume = async () => {
    if (!activeTrip || pausingDrive) return;
    setActionError('');
    setPausingDrive(true);
    try {
      if (snapshot.isPaused) {
        audio.beginSession();
        inference.resume();
        await syncQueue.resumeTrip(activeTrip.clientUuid);
      } else {
        inference.pause();
        await audio.endSession();
        await syncQueue.pauseTrip(activeTrip.clientUuid);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update trip pause state.');
    } finally {
      setPausingDrive(false);
    }
  };

  const handleEndDrive = useCallback(async () => {
    setActionError('');
    setEndingDrive(true);
    try {
      await audio.endSession();
      const snapScore = snapshotRef.current.safetyScore;
      await inference.stop();
      await audio.endSession();
      if (remoteSessionIdRef.current && (await platform.isOnline())) {
        await auth
          .authenticatedCall((tok) => transport.stopTrip(tok, remoteSessionIdRef.current!))
          .catch(() => {});
      }
      if (activeTripRef.current) {
        const finished = await syncQueue.endTrip(
          activeTripRef.current.clientUuid,
          snapScore ?? undefined,
        );
        setCompletedTrip(finished);
      }
      remoteSessionIdRef.current = undefined;
      setActiveTrip(null);
      setPhase('summary');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Error ending trip. Try again.');
    } finally {
      void audio.endSession();
      setEndingDrive(false);
    }
  }, [audio, auth, inference, platform, syncQueue, transport]);

  if (phase === 'pretrip') {
    return (
      <ScreenContainer>
        <NightHeroPanel tone="night" contentStyle={styles.pretripHero}>
          <Text style={styles.pretripHeroTitle}>Pre-Trip Setup</Text>
          <Text style={styles.pretripHeroSubtitle}>
            Mount your camera securely, verify framing, and test audio before driving.
          </Text>
        </NightHeroPanel>

        {isOffline ? (
          <ErrorBanner
            message="You are currently offline. Live server AI monitoring needs network connectivity; offline trips queue locally."
            tone="warning"
          />
        ) : null}

        {actionError ? (
          <ErrorBanner message={actionError} tone="error" onDismiss={() => setActionError('')} />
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
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>Vehicle</Text>
              <Text style={[styles.rowSub, { color: palette.textSecondary }]} numberOfLines={1}>
                Read-only assignment
              </Text>
            </View>
            <StatusBadge
              label={assignedVehicle}
              tone={assignedVehicle === 'Unassigned' ? 'caution' : 'neutral'}
            />
          </View>

          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: optInMileage }}
            onPress={() => void handleToggleMileage()}
            style={styles.switchRow}
          >
            <View style={styles.switchText}>
              <Text style={[styles.rowTitle, { color: palette.textPrimary }]}>
                GPS Mileage
              </Text>
              <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
                Optional trip distance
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
            loading={testingChime}
            onPress={() => void handleTestChime()}
          />
        </SurfaceCard>

        <ActionButton
          label="Start Drive Mode"
          largeDrive
          loading={startingDrive}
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
              ? 'Trip summary synced to your fleet history.'
              : 'Saved locally on device and queued to sync when online.'}
          </Text>
        </View>

        <SurfaceCard style={styles.summaryCard}>
          <Text style={[styles.summaryScore, { color: palette.textPrimary }]}>
            {completedTrip ? `${completedTrip.safetyScore} / 100` : '—'}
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

  // Automotive OLED Drive Mode — 100% honest visual semantics (never green on failure/connecting)
  const isSensorUnavailable =
    snapshot.sensorStatus === 'error' ||
    snapshot.sensorStatus === 'connecting' ||
    snapshot.sensorStatus === 'reconnecting' ||
    snapshot.sensorStatus === 'calibrating' ||
    snapshot.safetyScore === null;

  const haloColor =
    snapshot.sensorStatus === 'error'
      ? palette.statusCritical
      : snapshot.sensorStatus === 'connecting' ||
          snapshot.sensorStatus === 'reconnecting' ||
          snapshot.sensorStatus === 'calibrating' ||
          snapshot.sensorStatus === 'paused'
        ? palette.statusCaution
        : snapshot.safetyState === 'critical'
          ? palette.statusCritical
          : snapshot.safetyState === 'warning' || snapshot.safetyState === 'caution'
            ? palette.statusCaution
            : palette.statusSafe;

  const connectionBadgeLabel = isOffline
    ? 'Offline — AI Paused'
    : snapshot.sensorStatus === 'error'
      ? 'AI Error'
      : snapshot.sensorStatus === 'reconnecting'
        ? 'Reconnecting...'
        : snapshot.sensorStatus === 'connecting'
          ? 'Connecting...'
          : snapshot.mode === 'server'
            ? 'Live Server AI'
            : 'On-Device Mode';

  const connectionBadgeTone =
    isOffline || snapshot.sensorStatus === 'error'
      ? 'critical'
      : snapshot.sensorStatus === 'connecting' ||
          snapshot.sensorStatus === 'reconnecting' ||
          snapshot.sensorStatus === 'calibrating'
        ? 'caution'
        : 'safe';

  return (
    <ScreenContainer scrollable={false} contentStyle={styles.driveRoot}>
      <View style={styles.driveTopBar}>
        <View style={styles.driveBadgeRow}>
          <StatusBadge label={connectionBadgeLabel} tone={connectionBadgeTone} />
          {snapshot.thermalThrottled ? (
            <StatusBadge label={`Thermal ${snapshot.targetFps} FPS`} tone="caution" />
          ) : null}
        </View>
        <Text style={[styles.timerText, { color: palette.textPrimary }]}>
          {formatDuration(elapsedSec)}
        </Text>
      </View>

      {snapshot.sensorStatus === 'error' ? (
        <ErrorBanner
          message={snapshot.sensorError ?? 'AI monitoring sensor unavailable.'}
          tone="error"
          onRetry={snapshot.mode === 'server' ? () => void handleRetryConnection() : undefined}
          retryLabel={retryingConn ? 'Retrying...' : 'Retry'}
        />
      ) : actionError ? (
        <ErrorBanner message={actionError} tone="warning" onDismiss={() => setActionError('')} />
      ) : null}

      <View style={[styles.driveMain, isLandscape && styles.driveMainLandscape]}>
        <View style={[styles.haloCard, { borderColor: haloColor, backgroundColor: palette.bgSurface }]}>
          <View style={[styles.haloRing, { borderColor: haloColor }]}>
            <Text style={[styles.haloScore, { color: haloColor }]}>
              {isSensorUnavailable ? '—' : snapshot.safetyScore}
            </Text>
          </View>
          <Text style={[styles.haloHeadline, { color: palette.textPrimary }]}>
            {snapshot.statusHeadline}
          </Text>
          <Text style={[styles.haloDetail, { color: palette.textSecondary }]}>
            {snapshot.statusDetail}
          </Text>
          {snapshot.sensorStatus === 'error' && snapshot.mode === 'server' ? (
            <ActionButton
              label="Retry AI Server Connection"
              variant="secondary"
              loading={retryingConn}
              onPress={() => void handleRetryConnection()}
            />
          ) : null}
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
            loading={pausingDrive}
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
          label={endingDrive ? 'Ending Trip...' : 'Hold 1.5s to End Trip'}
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
              Sensor Status: {snapshot.sensorStatus.toUpperCase()} • Mode: {snapshot.mode}
            </Text>
            <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
              Eye Openness (EAR): {snapshot.ear.toFixed(3)} ({snapshot.eyeStatus})
            </Text>
            <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
              Head Yaw / Pitch: {snapshot.yaw.toFixed(1)}° / {snapshot.pitch.toFixed(1)}° ({snapshot.headPose})
            </Text>
            <Text style={[styles.rowSub, { color: palette.textSecondary }]}>
              Target Rate: {snapshot.targetFps} FPS • Last Frame:{' '}
              {snapshot.lastFrameAtMs ? new Date(snapshot.lastFrameAtMs).toLocaleTimeString() : 'None'}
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
    ...Type.titleLg,
  },
  subtitle: {
    ...Type.bodySm,
    lineHeight: 20,
  },
  pretripHero: {
    gap: Spacing.sm,
  },
  pretripHeroTitle: {
    ...Type.titleLg,
    color: '#FFFFFF',
  },
  pretripHeroSubtitle: {
    ...Type.bodySm,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.72)',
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
    borderWidth: 1,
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
    ...Type.driveHero,
    fontVariant: ['tabular-nums'],
  },
  haloHeadline: {
    ...Type.titleLg,
    textAlign: 'center',
  },
  haloDetail: {
    ...Type.body,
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
