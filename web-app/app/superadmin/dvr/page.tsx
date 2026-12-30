'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { SaBusyLabel, SaModal } from '@/app/superadmin/components/SaModal';
import { DvrDeviceFormModal } from '@/components/dvr/DvrDeviceFormModal';
import { DvrDeviceList } from '@/components/dvr/DvrDeviceList';
import { DvrLiveViewer } from '@/components/dvr/DvrLiveViewer';
import { dvrApi, DvrDevice, DvrDevicePayload, DvrHealth } from '@/lib/dvrApi';

export default function SuperadminDvrPage() {
  const [devices, setDevices] = useState<DvrDevice[]>([]);
  const [health, setHealth] = useState<DvrHealth | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<DvrDevice | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DvrDevice | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setPageError('');
      const [deviceList, healthData] = await Promise.all([
        dvrApi.listDevices(),
        dvrApi.getHealth(),
      ]);
      setDevices(deviceList);
      setHealth(healthData);
      setSelectedDeviceId((curr) => {
        if (curr && deviceList.some((d) => d.id === curr)) return curr;
        return deviceList[0]?.id ?? null;
      });
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : 'Failed to load DVR devices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const refreshDevices = useCallback(async () => {
    try {
      const updated = await dvrApi.listDevices();
      setDevices(updated);
    } catch {
      // Keep current list on transient refresh failure
    }
  }, []);

  const handleSaveDevice = async (payload: DvrDevicePayload) => {
    setNotice('');
    setPageError('');
    if (editingDevice) {
      const updated = await dvrApi.updateDevice(editingDevice.id, payload);
      setDevices((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setSelectedDeviceId(updated.id);
      setNotice(`Updated "${updated.name}".`);
    } else {
      const created = await dvrApi.createDevice(payload);
      setDevices((prev) => [created, ...prev]);
      setSelectedDeviceId(created.id);
      setNotice(`Added "${created.name}".`);
    }
  };

  const handleConnect = async (device: DvrDevice) => {
    try {
      setBusyDeviceId(device.id);
      setNotice('');
      setPageError('');
      const result = await dvrApi.connectDevice(device.id);
      await refreshDevices();
      setSelectedDeviceId(device.id);
      if (result.connected) {
        setNotice(result.message);
      } else {
        setPageError(result.error || result.message);
      }
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : 'Failed to connect to DVR.');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleDisconnect = async (device: DvrDevice) => {
    try {
      setBusyDeviceId(device.id);
      setNotice('');
      await dvrApi.disconnectDevice(device.id);
      await refreshDevices();
      setNotice(`Disconnected "${device.name}".`);
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : 'Failed to disconnect DVR.');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      setPageError('');
      await dvrApi.deleteDevice(deleteTarget.id);
      setDevices((prev) => {
        const remaining = prev.filter((d) => d.id !== deleteTarget.id);
        setSelectedDeviceId((curr) =>
          curr === deleteTarget.id ? (remaining[0]?.id ?? null) : curr,
        );
        return remaining;
      });
      setNotice(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : 'Failed to delete DVR.');
    } finally {
      setDeleting(false);
    }
  };

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) ?? null;

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>DVR Monitoring</h1>
          <p>
            Connect Hikvision DVR devices and view live camera streams via RTSP &amp; FFmpeg.
            Live viewing only — no AI detection is run on DVR footage.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="sa-btn" onClick={() => void loadData()} disabled={loading}>
            <SaBusyLabel
              busy={loading}
              idle={
                <>
                  <RefreshCw size={14} aria-hidden />
                  <span>Refresh</span>
                </>
              }
              busyText="Loading…"
            />
          </button>
          <button
            type="button"
            className="sa-btn sa-btn-primary"
            onClick={() => {
              setEditingDevice(null);
              setFormOpen(true);
            }}
          >
            <Plus size={14} aria-hidden />
            <span>Add DVR</span>
          </button>
        </div>
      </div>

      {health && !health.ffmpeg_available ? (
        <div
          className="sa-card"
          style={{
            marginBottom: 12,
            borderColor: 'var(--sa-warn)',
            background: 'var(--sa-warn-soft)',
            fontSize: '0.8rem',
          }}
          role="status"
        >
          <strong>FFmpeg not detected on backend.</strong> Install FFmpeg /{' '}
          <span className="sa-mono">ffmpeg-static</span> or set{' '}
          <span className="sa-mono">FFMPEG_PATH</span> to enable live video streaming.
        </div>
      ) : null}

      {pageError ? (
        <div className="sa-error" style={{ marginBottom: 12 }} role="alert">
          {pageError}
        </div>
      ) : null}

      {notice ? (
        <div
          className="sa-card"
          style={{
            marginBottom: 12,
            borderColor: 'var(--sa-ok)',
            background: 'var(--sa-ok-soft)',
            fontSize: '0.8rem',
          }}
          role="status"
        >
          {notice}
        </div>
      ) : null}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(280px, 360px) minmax(0, 1fr)',
          gap: '1rem',
          alignItems: 'start',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="sa-label" style={{ margin: 0 }}>
              DVR Devices ({devices.length})
            </span>
            {health ? (
              <span className={health.ffmpeg_available ? 'sa-badge sa-badge-ok' : 'sa-badge sa-badge-warn'}>
                {health.ffmpeg_available ? 'FFmpeg Ready' : 'FFmpeg Missing'}
              </span>
            ) : null}
          </div>

          {loading ? (
            <div className="sa-card sa-muted" style={{ textAlign: 'center', fontSize: '0.82rem' }}>
              Loading DVR devices…
            </div>
          ) : (
            <DvrDeviceList
              devices={devices}
              selectedDeviceId={selectedDeviceId}
              busyDeviceId={busyDeviceId}
              onSelect={(d) => setSelectedDeviceId(d.id)}
              onConnect={(d) => void handleConnect(d)}
              onDisconnect={(d) => void handleDisconnect(d)}
              onEdit={(d) => {
                setEditingDevice(d);
                setFormOpen(true);
              }}
              onDelete={(d) => setDeleteTarget(d)}
            />
          )}
        </div>

        <DvrLiveViewer
          device={selectedDevice}
          ffmpegAvailable={health?.ffmpeg_available ?? true}
          onStatusChange={() => void refreshDevices()}
        />
      </div>

      <DvrDeviceFormModal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingDevice(null);
        }}
        onSubmit={handleSaveDevice}
        editingDevice={editingDevice}
      />

      <SaModal
        open={Boolean(deleteTarget)}
        variant="dialog"
        title="Delete DVR device"
        subtitle="Stops any active stream and permanently removes this DVR configuration."
        onClose={() => setDeleteTarget(null)}
        closeDisabled={deleting}
        footer={
          <>
            <button
              type="button"
              className="sa-btn sa-btn-ghost"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancel
            </button>
            <button
              type="button"
              className={`sa-btn sa-btn-danger${deleting ? ' sa-btn-busy' : ''}`}
              onClick={() => void handleConfirmDelete()}
              disabled={deleting}
            >
              <SaBusyLabel busy={deleting} idle="Delete DVR" busyText="Deleting…" />
            </button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: '0.88rem' }}>
          Delete <strong>{deleteTarget?.name}</strong>{' '}
          <span className="sa-mono sa-muted">
            ({deleteTarget?.host}:{deleteTarget?.rtsp_port})
          </span>
          ?
        </p>
      </SaModal>
    </>
  );
}
