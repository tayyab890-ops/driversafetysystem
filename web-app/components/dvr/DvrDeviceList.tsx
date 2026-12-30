'use client';

import React from 'react';
import { Pencil, PlugZap, Server, Trash2, Unplug, Video } from 'lucide-react';
import { DvrDevice } from '@/lib/dvrApi';

interface DvrDeviceListProps {
  devices: DvrDevice[];
  selectedDeviceId: string | null;
  busyDeviceId: string | null;
  onSelect: (device: DvrDevice) => void;
  onConnect: (device: DvrDevice) => void;
  onDisconnect: (device: DvrDevice) => void;
  onEdit: (device: DvrDevice) => void;
  onDelete: (device: DvrDevice) => void;
}

function badgeClass(status: DvrDevice['status']): { cls: string; label: string } {
  switch (status) {
    case 'streaming':
      return { cls: 'sa-badge sa-badge-ok', label: 'Streaming' };
    case 'connected':
      return { cls: 'sa-badge sa-badge-ok', label: 'Connected' };
    case 'connecting':
      return { cls: 'sa-badge sa-badge-warn', label: 'Connecting' };
    case 'error':
      return { cls: 'sa-badge sa-badge-danger', label: 'Error' };
    case 'disconnected':
    default:
      return { cls: 'sa-badge sa-badge-info', label: 'Disconnected' };
  }
}

export function DvrDeviceList({
  devices,
  selectedDeviceId,
  busyDeviceId,
  onSelect,
  onConnect,
  onDisconnect,
  onEdit,
  onDelete,
}: DvrDeviceListProps) {
  if (devices.length === 0) {
    return (
      <div className="sa-card" style={{ textAlign: 'center', padding: '1.75rem 1rem' }}>
        <Server size={20} style={{ margin: '0 auto 0.5rem', opacity: 0.55 }} aria-hidden />
        <p style={{ margin: 0, fontWeight: 600 }}>No DVR devices configured</p>
        <p className="sa-muted" style={{ margin: '0.35rem 0 0', fontSize: '0.8rem' }}>
          Click &ldquo;Add DVR&rdquo; to connect a Hikvision DVR using your IP, ports, and credentials.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {devices.map((device) => {
        const isSelected = device.id === selectedDeviceId;
        const isBusy = device.id === busyDeviceId;
        const badge = badgeClass(device.status);
        const connected =
          device.is_connected ||
          device.status === 'connected' ||
          device.status === 'streaming';

        return (
          <div
            key={device.id}
            className="sa-card"
            onClick={() => onSelect(device)}
            style={{
              cursor: 'pointer',
              borderColor: isSelected ? 'var(--sa-indigo)' : 'var(--sa-border)',
              borderLeftWidth: isSelected ? 'var(--sa-guard)' : '1px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'flex-start' }}>
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: '0.92rem', color: 'var(--sa-white)' }}>
                  {device.name}
                </strong>
                <div className="sa-mono sa-muted" style={{ fontSize: '0.74rem', marginTop: 3 }}>
                  {device.host} &bull; RTSP {device.rtsp_port} &bull; HTTP {device.http_port}
                </div>
                <div className="sa-mono" style={{ fontSize: '0.7rem', color: 'var(--sa-text-dim)', marginTop: 3 }}>
                  {device.channels} {device.channels === 1 ? 'Channel' : 'Channels'} &bull; Default:{' '}
                  {device.default_stream === 'main' ? 'Main' : 'Sub'}
                </div>
              </div>
              <span className={badge.cls}>{badge.label}</span>
            </div>

            {device.error ? (
              <div className="sa-error" style={{ marginTop: 10, fontSize: '0.74rem' }} role="alert">
                {device.error}
              </div>
            ) : null}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.4rem',
                marginTop: '0.75rem',
                paddingTop: '0.65rem',
                borderTop: '1px solid var(--sa-border)',
                alignItems: 'center',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {connected ? (
                <button
                  type="button"
                  className="sa-btn"
                  onClick={() => onDisconnect(device)}
                  disabled={isBusy}
                >
                  <Unplug size={13} aria-hidden />
                  <span>{isBusy ? 'Working…' : 'Disconnect'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="sa-btn sa-btn-primary"
                  onClick={() => onConnect(device)}
                  disabled={isBusy}
                >
                  <PlugZap size={13} aria-hidden />
                  <span>{isBusy ? 'Connecting…' : 'Connect'}</span>
                </button>
              )}

              <button
                type="button"
                className="sa-btn sa-btn-ghost"
                onClick={() => onSelect(device)}
              >
                <Video size={13} aria-hidden />
                <span>View</span>
              </button>

              <div style={{ display: 'flex', gap: '0.35rem', marginLeft: 'auto' }}>
                <button
                  type="button"
                  className="sa-btn sa-btn-ghost"
                  onClick={() => onEdit(device)}
                  disabled={isBusy}
                  aria-label={`Edit ${device.name}`}
                >
                  <Pencil size={13} aria-hidden />
                </button>
                <button
                  type="button"
                  className="sa-btn sa-btn-danger"
                  onClick={() => onDelete(device)}
                  disabled={isBusy}
                  aria-label={`Delete ${device.name}`}
                >
                  <Trash2 size={13} aria-hidden />
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
