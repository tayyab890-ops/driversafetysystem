import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ActionButton } from '../../../components/ui/ActionButton';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ErrorBanner } from '../../../components/ui/ErrorBanner';
import { NightHeroPanel } from '../../../components/ui/NightHeroPanel';
import { ScreenContainer } from '../../../components/ui/ScreenContainer';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { StatusBadge, type BadgeTone } from '../../../components/ui/StatusBadge';
import { SurfaceCard } from '../../../components/ui/SurfaceCard';
import { TextField } from '../../../components/ui/TextField';
import type {
  DvrConnectionState,
  DvrDevice,
  DvrDevicePayload,
  DvrHealth,
  DvrStreamType,
} from '../../../domain/types';
import { useAppModules } from '../../../modules/appContainer';
import { useCalmTheme } from '../../../theme/ThemeProvider';
import { Fonts, Spacing, Type, Typography } from '../../../theme/tokens';

function statusBadgeMeta(status: DvrConnectionState): { label: string; tone: BadgeTone } {
  switch (status) {
    case 'streaming':
      return { label: 'LIVE', tone: 'accent' };
    case 'connected':
      return { label: 'CONNECTED', tone: 'safe' };
    case 'connecting':
      return { label: 'CONNECTING', tone: 'caution' };
    case 'error':
      return { label: 'ERROR', tone: 'critical' };
    default:
      return { label: 'OFFLINE', tone: 'neutral' };
  }
}

export default function AdminDvrDashboardScreen() {
  const router = useRouter();
  const { fleet } = useAppModules();
  const { palette } = useCalmTheme();

  const [devices, setDevices] = useState<DvrDevice[]>([]);
  const [health, setHealth] = useState<DvrHealth | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [bannerInfo, setBannerInfo] = useState('');

  // Add / Edit modal state
  const [formVisible, setFormVisible] = useState(false);
  const [editingDevice, setEditingDevice] = useState<DvrDevice | null>(null);
  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [httpPort, setHttpPort] = useState('80');
  const [rtspPort, setRtspPort] = useState('554');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [channels, setChannels] = useState('4');
  const [defaultStream, setDefaultStream] = useState<DvrStreamType>('sub');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const [list, dvrHealth] = await Promise.all([
        fleet.listDvrDevices(),
        fleet.getDvrHealth().catch(() => null),
      ]);
      setDevices(list);
      if (dvrHealth) setHealth(dvrHealth);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load DVR devices.');
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, [fleet]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const openCreateModal = () => {
    setEditingDevice(null);
    setName('');
    setHost('');
    setHttpPort('80');
    setRtspPort('554');
    setUsername('admin');
    setPassword('');
    setChannels('4');
    setDefaultStream('sub');
    setFormError('');
    setFormVisible(true);
  };

  const openEditModal = (device: DvrDevice) => {
    setEditingDevice(device);
    setName(device.name);
    setHost(device.host);
    setHttpPort(String(device.httpPort));
    setRtspPort(String(device.rtspPort));
    setUsername(device.username);
    setPassword('');
    setChannels(String(device.channels));
    setDefaultStream(device.defaultStream);
    setFormError('');
    setFormVisible(true);
  };

  const handleSaveDevice = async () => {
    setFormError('');
    const parsedHttp = Number(httpPort);
    const parsedRtsp = Number(rtspPort);
    const parsedChannels = Number(channels);

    if (!name.trim()) {
      setFormError('Enter a device name.');
      return;
    }
    if (!host.trim() || host.includes('://')) {
      setFormError('Enter a valid IP address or hostname without http:// or rtsp://.');
      return;
    }
    if (!username.trim()) {
      setFormError('Enter the DVR username.');
      return;
    }
    if (!editingDevice && !password.trim()) {
      setFormError('Enter the DVR password.');
      return;
    }
    if (!Number.isInteger(parsedHttp) || parsedHttp < 1 || parsedHttp > 65535) {
      setFormError('HTTP port must be between 1 and 65535.');
      return;
    }
    if (!Number.isInteger(parsedRtsp) || parsedRtsp < 1 || parsedRtsp > 65535) {
      setFormError('RTSP port must be between 1 and 65535.');
      return;
    }
    if (!Number.isInteger(parsedChannels) || parsedChannels < 1 || parsedChannels > 32) {
      setFormError('Channels must be between 1 and 32.');
      return;
    }

    const payload: DvrDevicePayload = {
      name: name.trim(),
      host: host.trim(),
      httpPort: parsedHttp,
      rtspPort: parsedRtsp,
      username: username.trim(),
      password: password.trim() || undefined,
      channels: parsedChannels,
      defaultStream,
    };

    setSaving(true);
    try {
      if (editingDevice) {
        await fleet.updateDvrDevice(editingDevice.id, payload);
        setBannerInfo(`Updated ${payload.name}.`);
      } else {
        await fleet.createDvrDevice(payload);
        setBannerInfo(`Added ${payload.name}.`);
      }
      setFormVisible(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save DVR device.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleConnection = async (device: DvrDevice) => {
    setBusyDeviceId(device.id);
    setError('');
    setBannerInfo('');
    try {
      if (device.isConnected) {
        await fleet.disconnectDvrDevice(device.id);
        setBannerInfo(`Disconnected from ${device.name}.`);
      } else {
        const res = await fleet.connectDvrDevice(device.id);
        if (!res.connected) {
          setError(res.error || res.message || 'Connection failed.');
        } else if (res.error) {
          setBannerInfo(res.error);
        } else {
          setBannerInfo(res.message);
        }
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update DVR connection.');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const confirmDeleteDevice = (device: DvrDevice) => {
    Alert.alert(
      'Delete DVR Device',
      `Remove "${device.name}" from DVR Monitoring?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusyDeviceId(device.id);
              setError('');
              try {
                await fleet.deleteDvrDevice(device.id);
                setBannerInfo(`Removed ${device.name}.`);
                await loadData();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to delete DVR device.');
              } finally {
                setBusyDeviceId(null);
              }
            })();
          },
        },
      ],
    );
  };

  const connectedCount = devices.filter((d) => d.isConnected).length;
  const streamingCount = devices.filter((d) => d.isStreaming).length;

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={() => void loadData()}>
      <View style={styles.topRow}>
        <ActionButton label="Back" variant="ghost" onPress={() => router.back()} />
        <ActionButton label="Add DVR" variant="secondary" onPress={openCreateModal} />
      </View>

      <NightHeroPanel tone="dusk" contentStyle={styles.heroRow}>
        <View style={styles.heroText}>
          <Text style={styles.titleHero}>DVR Monitoring</Text>
          <Text style={styles.subHero}>
            Live RTSP camera feeds & fleet NVR units
          </Text>
        </View>
        <StatusBadge
          label={streamingCount > 0 ? `${streamingCount} Live` : `${connectedCount} Connected`}
          tone={streamingCount > 0 ? 'accent' : connectedCount > 0 ? 'safe' : 'neutral'}
        />
      </NightHeroPanel>

      {health && !health.ffmpegAvailable ? (
        <ErrorBanner
          message="FFmpeg is not available on the backend server. Live video streaming requires FFmpeg."
          tone="warning"
        />
      ) : null}

      {bannerInfo ? (
        <ErrorBanner message={bannerInfo} tone="info" onDismiss={() => setBannerInfo('')} />
      ) : null}

      {error ? (
        <ErrorBanner message={error} tone="error" onRetry={() => void loadData()} />
      ) : null}

      <View style={styles.kpiGrid}>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>DVR Units</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>{devices.length}</Text>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCell}>
          <Text style={[styles.kpiLabel, { color: palette.textSecondary }]}>Connected</Text>
          <Text style={[styles.kpiValue, { color: palette.textPrimary }]}>{connectedCount}</Text>
        </SurfaceCard>
      </View>

      {initialLoading && devices.length === 0 ? (
        <SurfaceCard style={styles.loadingCard}>
          <ActivityIndicator size="large" color={palette.accentPrimary} />
          <Text style={[styles.sub, { color: palette.textSecondary }]}>
            Loading DVR devices...
          </Text>
        </SurfaceCard>
      ) : devices.length === 0 ? (
        <SurfaceCard>
          <EmptyState
            icon="videocam-outline"
            title="No DVR Devices"
            description="Add a Hikvision DVR or NVR to connect and monitor live camera channels."
            actionLabel="Add DVR Device"
            onAction={openCreateModal}
          />
        </SurfaceCard>
      ) : (
        devices.map((device) => {
          const badge = statusBadgeMeta(device.status);
          const isBusy = busyDeviceId === device.id;
          return (
            <SurfaceCard key={device.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.deviceTitleWrap}>
                  <Ionicons
                    name="videocam-outline"
                    size={20}
                    color={device.isConnected ? palette.accentPrimary : palette.textSecondary}
                  />
                  <Text
                    style={[styles.rowTitle, { color: palette.textPrimary }]}
                    numberOfLines={1}
                  >
                    {device.name}
                  </Text>
                </View>
                <StatusBadge label={badge.label} tone={badge.tone} />
              </View>

              <Text style={[styles.sub, { color: palette.textSecondary }]} numberOfLines={1}>
                {device.host}:{device.rtspPort} · {device.channels} ch ·{' '}
                {device.defaultStream.toUpperCase()} stream
              </Text>

              {device.error ? (
                <Text style={[styles.errorText, { color: palette.statusCritical }]}>
                  {device.error}
                </Text>
              ) : null}

              <View style={styles.actionsRow}>
                <ActionButton
                  label="Live View"
                  variant="primary"
                  style={styles.flexBtn}
                  onPress={() => router.push(`/(admin)/dvr/${device.id}` as Href)}
                />
                <ActionButton
                  label={device.isConnected ? 'Disconnect' : 'Connect'}
                  variant={device.isConnected ? 'secondary' : 'safe'}
                  loading={isBusy}
                  style={styles.flexBtn}
                  onPress={() => void handleToggleConnection(device)}
                />
              </View>

              <View style={styles.secondaryActions}>
                <Pressable
                  onPress={() => openEditModal(device)}
                  style={styles.inlineLink}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${device.name}`}
                >
                  <Ionicons name="create-outline" size={16} color={palette.textSecondary} />
                  <Text style={[styles.caption, { color: palette.textSecondary }]}>Edit</Text>
                </Pressable>
                <Pressable
                  onPress={() => confirmDeleteDevice(device)}
                  style={styles.inlineLink}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${device.name}`}
                >
                  <Ionicons name="trash-outline" size={16} color={palette.statusCritical} />
                  <Text style={[styles.caption, { color: palette.statusCritical }]}>Delete</Text>
                </Pressable>
              </View>
            </SurfaceCard>
          );
        })
      )}

      <Modal
        visible={formVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setFormVisible(false)}
      >
        <ScreenContainer>
          <View style={styles.topRow}>
            <ActionButton label="Cancel" variant="ghost" onPress={() => setFormVisible(false)} />
            <Text style={[styles.modalTitle, { color: palette.textPrimary }]}>
              {editingDevice ? 'Edit DVR Device' : 'Add DVR Device'}
            </Text>
            <View style={{ width: 64 }} />
          </View>

          {formError ? (
            <ErrorBanner message={formError} tone="error" onDismiss={() => setFormError('')} />
          ) : null}

          <SurfaceCard style={styles.card}>
            <TextField
              label="Device Name"
              value={name}
              onChangeText={setName}
              placeholder="Depot North Bay DVR"
            />
            <TextField
              label="Host / IP Address"
              value={host}
              onChangeText={setHost}
              placeholder="192.168.10.42"
              autoCapitalize="none"
            />
            <View style={styles.twoCol}>
              <View style={styles.flexBtn}>
                <TextField
                  label="HTTP Port"
                  value={httpPort}
                  onChangeText={setHttpPort}
                  keyboardType="number-pad"
                />
              </View>
              <View style={styles.flexBtn}>
                <TextField
                  label="RTSP Port"
                  value={rtspPort}
                  onChangeText={setRtspPort}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <TextField
              label="Username"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
            />
            <TextField
              label={editingDevice ? 'Password (leave blank to keep)' : 'Password'}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder={editingDevice ? '••••••••' : 'DVR password'}
            />
            <TextField
              label="Channels (1-32)"
              value={channels}
              onChangeText={setChannels}
              keyboardType="number-pad"
            />

            <View style={styles.streamField}>
              <Text style={[styles.fieldLabel, { color: palette.textPrimary }]}>
                Default Stream
              </Text>
              <SegmentedControl<DvrStreamType>
                value={defaultStream}
                onChange={setDefaultStream}
                options={[
                  { value: 'sub', label: 'Sub (Fast)' },
                  { value: 'main', label: 'Main (HD)' },
                ]}
              />
            </View>

            <ActionButton
              label={editingDevice ? 'Save Changes' : 'Add DVR Device'}
              loading={saving}
              onPress={() => void handleSaveDevice()}
            />
          </SurfaceCard>
        </ScreenContainer>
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
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  heroText: {
    flex: 1,
    gap: 2,
  },
  titleHero: {
    ...Type.titleLg,
    color: '#FFFFFF',
  },
  subHero: {
    fontSize: Typography.bodySm,
    color: 'rgba(255,255,255,0.72)',
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  kpiCell: {
    flex: 1,
    gap: Spacing.xs,
  },
  kpiLabel: {
    fontSize: Typography.caption,
    fontFamily: Fonts.bodySemiBold,
  },
  kpiValue: {
    fontSize: Typography.titleMd,
    fontFamily: Fonts.headingBold,
    fontVariant: ['tabular-nums'],
  },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.md,
  },
  card: {
    gap: Spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  deviceTitleWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  rowTitle: {
    flex: 1,
    fontFamily: Fonts.heading,
    fontSize: Typography.subtitle,
  },
  sub: {
    fontSize: Typography.bodySm,
  },
  caption: {
    fontFamily: Fonts.bodyMedium,
    fontSize: Typography.caption,
  },
  errorText: {
    fontFamily: Fonts.bodyMedium,
    fontSize: Typography.caption,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  secondaryActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.lg,
    paddingTop: Spacing.xs,
  },
  inlineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  modalTitle: {
    ...Type.subtitle,
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  streamField: {
    gap: Spacing.xs + 2,
  },
  fieldLabel: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: Typography.bodySm,
  },
});
