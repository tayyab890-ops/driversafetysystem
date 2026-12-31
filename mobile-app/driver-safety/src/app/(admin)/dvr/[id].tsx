import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoPlayerStatus } from 'expo-video';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { StatusBadge, type BadgeTone } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import type { DvrConnectionState, DvrDevice, DvrStreamType } from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Fonts, Radii, Spacing, Type, Typography } from '../../../theme/tokens';

type ViewerState = 'idle' | 'connecting' | 'live' | 'error';

function connectionBadge(
  status: DvrConnectionState,
  viewerState: ViewerState,
): { label: string; tone: BadgeTone } {
  if (viewerState === 'live') return { label: 'STREAMING LIVE', tone: 'accent' };
  if (viewerState === 'connecting' || status === 'connecting') {
    return { label: 'CONNECTING', tone: 'caution' };
  }
  if (viewerState === 'error' || status === 'error') {
    return { label: 'CONNECTION ERROR', tone: 'critical' };
  }
  if (status === 'connected') return { label: 'CONNECTED', tone: 'safe' };
  return { label: 'DISCONNECTED', tone: 'neutral' };
}

export default function AdminDvrLiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [device, setDevice] = useState<DvrDevice | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState(1);
  const [selectedStream, setSelectedStream] = useState<DvrStreamType>('sub');
  const [streamRequested, setStreamRequested] = useState(false);
  const [playerStatus, setPlayerStatus] = useState<VideoPlayerStatus>('idle');
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStartedPlayback, setHasStartedPlayback] = useState(false);
  const [streamNonce, setStreamNonce] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const mountedDeviceIdRef = useRef<string | null>(null);
  const autoStartedRef = useRef(false);

  const loadDevice = useCallback(async () => {
    if (!id) return;
    setRefreshing(true);
    setError('');
    try {
      const dev = await fleet.getDvrDevice(id);
      setDevice(dev);
      mountedDeviceIdRef.current = dev.id;
      setSelectedStream((prev) => prev || dev.defaultStream);
      if (dev.isConnected && !autoStartedRef.current) {
        autoStartedRef.current = true;
        setStreamRequested(true);
        setStreamNonce((n) => n + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load DVR device.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, fleet]);

  useFocusEffect(
    useCallback(() => {
      void loadDevice();
      return () => {
        autoStartedRef.current = false;
        const devId = mountedDeviceIdRef.current;
        if (devId) {
          void fleet.stopDvrStream(devId).catch(() => {});
        }
      };
    }, [loadDevice, fleet]),
  );

  const rawStreamUrl = useMemo(() => {
    if (!device || !streamRequested) return null;
    const base = fleet.getDvrStreamUrl(device.id, selectedChannel, selectedStream);
    if (!base) return null;
    if (base.startsWith('inmemory://')) {
      return null;
    }
    return `${base}&_t=${streamNonce}`;
  }, [device, streamRequested, fleet, selectedChannel, selectedStream, streamNonce]);

  const inMemoryBlocked = useMemo(() => {
    if (!device || !streamRequested) return false;
    const base = fleet.getDvrStreamUrl(device.id, selectedChannel, selectedStream);
    return Boolean(base?.startsWith('inmemory://'));
  }, [device, streamRequested, fleet, selectedChannel, selectedStream]);

  const player = useVideoPlayer(rawStreamUrl, (p) => {
    if (rawStreamUrl) {
      p.play();
    }
  });

  useEffect(() => {
    const statusSub = player.addListener('statusChange', (payload) => {
      setPlayerStatus(payload.status);
      if (payload.status === 'readyToPlay' && streamRequested) {
        player.play();
      } else if (payload.status === 'error') {
        const fallbackMsg = payload.error?.message || 'Unable to play live HLS stream.';
        setError(fallbackMsg);
        if (device && !inMemoryBlocked) {
          void fleet
            .getDvrDeviceStatus(device.id)
            .then((st) => {
              if (st.error) {
                setError(st.error);
              }
            })
            .catch(() => {});
        }
      }
    });
    const playingSub = player.addListener('playingChange', (payload) => {
      setIsPlaying(payload.isPlaying);
      if (payload.isPlaying) {
        setHasStartedPlayback(true);
      }
    });
    return () => {
      statusSub.remove();
      playingSub.remove();
    };
  }, [player, streamRequested, device, inMemoryBlocked, fleet]);

  const viewerState: ViewerState = useMemo(() => {
    if (inMemoryBlocked) return 'error';
    if (!streamRequested || !rawStreamUrl) return 'idle';
    if (playerStatus === 'error') return 'error';
    if ((playerStatus === 'readyToPlay' && isPlaying) || hasStartedPlayback) return 'live';
    return 'connecting';
  }, [inMemoryBlocked, streamRequested, rawStreamUrl, playerStatus, isPlaying, hasStartedPlayback]);

  const displayError = inMemoryBlocked
    ? 'Live video requires FastAPI backend mode (EXPO_PUBLIC_BACKEND_MODE=fastapi).'
    : error;

  // Poll backend runtime status while stream is requested
  useEffect(() => {
    if (!device || !streamRequested || inMemoryBlocked || viewerState === 'error') {
      return;
    }
    const timer = setInterval(() => {
      void fleet
        .getDvrDeviceStatus(device.id)
        .then((st) => {
          if (st.status === 'error' && st.error) {
            setStreamRequested(false);
            setError(st.error);
          }
        })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [device, streamRequested, inMemoryBlocked, viewerState, fleet]);

  const handleStartStream = useCallback(async () => {
    if (!device) return;
    setError('');
    setPlayerStatus('loading');
    setIsPlaying(false);
    setHasStartedPlayback(false);
    if (!device.isConnected) {
      setActionBusy(true);
      try {
        const res = await fleet.connectDvrDevice(device.id);
        if (!res.connected) {
          setStreamRequested(false);
          setPlayerStatus('error');
          setError(res.error || res.message || 'Unable to connect to DVR.');
          return;
        }
        const refreshed = await fleet.getDvrDevice(device.id);
        setDevice(refreshed);
      } catch (err) {
        setStreamRequested(false);
        setPlayerStatus('error');
        setError(err instanceof Error ? err.message : 'Unable to connect to DVR.');
        return;
      } finally {
        setActionBusy(false);
      }
    }
    setStreamRequested(true);
    setStreamNonce((n) => n + 1);
  }, [device, fleet]);

  const handleStopStream = useCallback(async () => {
    if (!device) return;
    setStreamRequested(false);
    setIsPlaying(false);
    setHasStartedPlayback(false);
    setPlayerStatus('idle');
    setError('');
    player.pause();
    try {
      await fleet.stopDvrStream(device.id);
    } catch {
      // Ignore stop errors if already stopped
    }
  }, [device, fleet, player]);

  const handleDisconnect = useCallback(async () => {
    if (!device) return;
    setActionBusy(true);
    setError('');
    try {
      player.pause();
      await fleet.disconnectDvrDevice(device.id);
      setStreamRequested(false);
      setIsPlaying(false);
      setHasStartedPlayback(false);
      setPlayerStatus('idle');
      setIsFullscreen(false);
      const updated = await fleet.getDvrDevice(device.id);
      setDevice(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disconnect DVR.');
    } finally {
      setActionBusy(false);
    }
  }, [device, fleet, player]);

  const handleSelectChannel = (ch: number) => {
    setSelectedChannel(ch);
    setError('');
    if (streamRequested) {
      setIsPlaying(false);
      setHasStartedPlayback(false);
      setPlayerStatus('loading');
      setStreamNonce((n) => n + 1);
    }
  };

  const handleSelectStream = (stream: DvrStreamType) => {
    setSelectedStream(stream);
    setError('');
    if (streamRequested) {
      setIsPlaying(false);
      setHasStartedPlayback(false);
      setPlayerStatus('loading');
      setStreamNonce((n) => n + 1);
    }
  };

  const renderVideoContent = (fullscreenMode: boolean) => (
    <View
      style={[
        fullscreenMode ? styles.fullscreenVideoBox : styles.videoBox,
        { borderColor: palette.borderHairline },
      ]}
    >
      {/* Top Overlay: LIVE indicator, camera/channel name, full-screen toggle */}
      <View style={styles.videoOverlayTop}>
        <View style={styles.overlayLeft}>
          <View
            style={[
              styles.livePill,
              {
                backgroundColor:
                  viewerState === 'live'
                    ? palette.statusCritical
                    : viewerState === 'connecting'
                      ? palette.statusCaution
                      : 'rgba(15, 23, 42, 0.72)',
              },
            ]}
          >
            <View
              style={[
                styles.liveDot,
                { backgroundColor: viewerState === 'live' ? '#FFFFFF' : 'rgba(255,255,255,0.65)' },
              ]}
            />
            <Text style={styles.livePillText}>
              {viewerState === 'live'
                ? 'LIVE'
                : viewerState === 'connecting'
                  ? 'CONNECTING'
                  : 'STANDBY'}
            </Text>
          </View>
          <View style={styles.channelOverlayPill}>
            <Text style={styles.channelOverlayText} numberOfLines={1}>
              {device?.name ?? 'Camera'} · CH {selectedChannel} ({selectedStream.toUpperCase()})
            </Text>
          </View>
        </View>

        <Pressable
          onPress={() => setIsFullscreen(!fullscreenMode)}
          style={styles.fullscreenBtn}
          accessibilityRole="button"
          accessibilityLabel={fullscreenMode ? 'Exit full screen' : 'Full screen video'}
        >
          <Ionicons
            name={fullscreenMode ? 'contract-outline' : 'expand-outline'}
            size={20}
            color="#FFFFFF"
          />
        </Pressable>
      </View>

      {/* Native HLS VideoView when stream is active */}
      {rawStreamUrl && viewerState !== 'error' ? (
        <VideoView
          player={player}
          style={styles.videoImage}
          contentFit="contain"
          nativeControls={false}
          fullscreenOptions={{ enable: false }}
        />
      ) : null}

      {/* Connecting / Error / Idle Overlays */}
      {viewerState === 'connecting' ? (
        <View style={styles.videoOverlayCenter}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={styles.videoHint}>
            Connecting to Channel {selectedChannel}...
          </Text>
        </View>
      ) : viewerState === 'error' ? (
        <View style={styles.videoCenter}>
          <Ionicons name="alert-circle-outline" size={38} color={palette.statusCritical} />
          <Text style={styles.videoErrorText}>
            {displayError || 'Unable to load camera stream.'}
          </Text>
          <ActionButton
            label="Retry Stream"
            variant="secondary"
            onPress={() => void handleStartStream()}
          />
        </View>
      ) : viewerState === 'idle' ? (
        <View style={styles.videoCenter}>
          <Ionicons name="videocam-outline" size={38} color="rgba(255,255,255,0.65)" />
          <Text style={styles.videoHint}>
            Channel {selectedChannel} ready
          </Text>
          <ActionButton label="Start Live View" onPress={() => void handleStartStream()} />
        </View>
      ) : null}
    </View>
  );

  const badge = device
    ? connectionBadge(device.status, viewerState)
    : { label: 'LOADING', tone: 'neutral' as BadgeTone };

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadDevice()}>
      <View style={styles.topRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
        <StatusBadge label={badge.label} tone={badge.tone} />
      </View>

      {loading && !device ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>
            Loading DVR camera...
          </Text>
        </SurfaceCard>
      ) : !device ? (
        <SurfaceCard>
          <EmptyState
            icon="videocam-off-outline"
            title="DVR Device Not Found"
            description="Return to DVR Monitoring to select or add a device."
            actionLabel="Back to DVR List"
            onAction={() => router.back()}
          />
        </SurfaceCard>
      ) : (
        <>
          <View style={styles.headerMeta}>
            <Text style={[styles.title, { color: palette.textPrimary }]}>{device.name}</Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              Channel {selectedChannel} of {device.channels} · {device.host}:{device.rtspPort}
            </Text>
          </View>

          {displayError ? (
            <ErrorBanner
              message={displayError}
              tone="error"
              onRetry={() => void handleStartStream()}
              onDismiss={() => setError('')}
            />
          ) : null}

          <SurfaceCard padding={Spacing.sm} style={styles.playerCard}>
            {renderVideoContent(false)}
          </SurfaceCard>

          <SurfaceCard style={styles.card}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Camera Selection
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.channelRow}
            >
              {Array.from({ length: device.channels }, (_, i) => i + 1).map((ch) => {
                const active = ch === selectedChannel;
                return (
                  <Pressable
                    key={ch}
                    onPress={() => handleSelectChannel(ch)}
                    style={[
                      styles.channelChip,
                      {
                        backgroundColor: active ? palette.accentPrimary : palette.bgElevated,
                        borderColor: active ? palette.accentPrimary : palette.borderHairline,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Camera Channel ${ch}`}
                  >
                    <Ionicons
                      name="videocam-outline"
                      size={15}
                      color={active ? palette.accentText : palette.textSecondary}
                    />
                    <Text
                      style={[
                        styles.channelChipText,
                        { color: active ? palette.accentText : palette.textPrimary },
                      ]}
                    >
                      CH {ch}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: palette.textPrimary }]}>
              Stream Quality
            </Text>
            <SegmentedControl<DvrStreamType>
              value={selectedStream}
              onChange={handleSelectStream}
              options={[
                { value: 'sub', label: 'Sub Stream (Fast)' },
                { value: 'main', label: 'Main Stream (HD)' },
              ]}
            />

            <View style={styles.controlsRow}>
              {streamRequested ? (
                <ActionButton
                  label="Stop Stream"
                  variant="secondary"
                  style={styles.flexBtn}
                  onPress={() => void handleStopStream()}
                />
              ) : (
                <ActionButton
                  label="Start Live View"
                  variant="primary"
                  style={styles.flexBtn}
                  loading={actionBusy}
                  onPress={() => void handleStartStream()}
                />
              )}

              {device.isConnected ? (
                <ActionButton
                  label="Disconnect"
                  variant="danger"
                  style={styles.flexBtn}
                  loading={actionBusy}
                  onPress={() => void handleDisconnect()}
                />
              ) : null}
            </View>
          </SurfaceCard>
        </>
      )}

      {/* Full-Screen Live Video Modal */}
      <Modal
        visible={isFullscreen}
        animationType="fade"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={() => setIsFullscreen(false)}
      >
        <SafeAreaView style={styles.fullscreenModal}>
          {renderVideoContent(true)}
        </SafeAreaView>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerMeta: {
    gap: Spacing.xs,
  },
  title: {
    ...Type.titleLg,
  },
  sub: {
    fontSize: Typography.bodySm,
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.md,
  },
  playerCard: {
    overflow: 'hidden',
  },
  videoBox: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#020617',
    borderRadius: Radii.md,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenModal: {
    flex: 1,
    backgroundColor: '#000000',
  },
  fullscreenVideoBox: {
    flex: 1,
    width: '100%',
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  videoOverlayTop: {
    position: 'absolute',
    top: Spacing.sm,
    left: Spacing.sm,
    right: Spacing.sm,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  overlayLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radii.full,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: Radii.full,
  },
  livePillText: {
    color: '#FFFFFF',
    fontFamily: Fonts.bodyBold,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  channelOverlayPill: {
    flexShrink: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radii.full,
  },
  channelOverlayText: {
    color: '#FFFFFF',
    fontFamily: Fonts.bodyMedium,
    fontSize: 12,
  },
  fullscreenBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    padding: Spacing.xs + 2,
    borderRadius: Radii.full,
  },
  videoOverlayCenter: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    padding: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  videoCenter: {
    padding: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  videoHint: {
    color: 'rgba(255,255,255,0.82)',
    fontFamily: Fonts.bodyMedium,
    fontSize: Typography.bodySm,
    textAlign: 'center',
  },
  videoErrorText: {
    color: '#FCA5A5',
    fontFamily: Fonts.bodyMedium,
    fontSize: Typography.bodySm,
    textAlign: 'center',
  },
  videoImage: {
    width: '100%',
    height: '100%',
  },
  card: {
    gap: Spacing.md,
  },
  sectionTitle: {
    fontFamily: Fonts.headingBold,
    fontSize: Typography.subtitle,
  },
  fieldLabel: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: Typography.bodySm,
  },
  channelRow: {
    gap: Spacing.sm,
    paddingVertical: 2,
  },
  channelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
  },
  channelChipText: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: Typography.bodySm,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
});
