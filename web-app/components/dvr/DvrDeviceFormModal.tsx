'use client';

import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { SaBusyLabel, SaModal } from '@/app/superadmin/components/SaModal';
import { DvrDevice, DvrDevicePayload, DvrStreamType } from '@/lib/dvrApi';

interface DvrDeviceFormModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: DvrDevicePayload) => Promise<void>;
  editingDevice?: DvrDevice | null;
}

export function DvrDeviceFormModal({
  open,
  onClose,
  onSubmit,
  editingDevice = null,
}: DvrDeviceFormModalProps) {
  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [httpPort, setHttpPort] = useState('80');
  const [rtspPort, setRtspPort] = useState('554');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [channels, setChannels] = useState('4');
  const [defaultStream, setDefaultStream] = useState<DvrStreamType>('sub');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setShowPassword(false);
    if (editingDevice) {
      setName(editingDevice.name);
      setHost(editingDevice.host);
      setHttpPort(String(editingDevice.http_port));
      setRtspPort(String(editingDevice.rtsp_port));
      setUsername(editingDevice.username);
      setPassword('');
      setChannels(String(editingDevice.channels));
      setDefaultStream(editingDevice.default_stream);
    } else {
      setName('');
      setHost('');
      setHttpPort('80');
      setRtspPort('554');
      setUsername('');
      setPassword('');
      setChannels('4');
      setDefaultStream('sub');
    }
  }, [open, editingDevice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedHttp = Number(httpPort);
    const parsedRtsp = Number(rtspPort);
    const parsedChannels = Number(channels);

    if (!name.trim()) {
      setError('Device name is required.');
      return;
    }
    if (!host.trim() || host.includes('://')) {
      setError('Enter only the IP address or hostname (without http:// or rtsp://).');
      return;
    }
    if (!Number.isInteger(parsedHttp) || parsedHttp < 1 || parsedHttp > 65535) {
      setError('HTTP port must be between 1 and 65535.');
      return;
    }
    if (!Number.isInteger(parsedRtsp) || parsedRtsp < 1 || parsedRtsp > 65535) {
      setError('RTSP port must be between 1 and 65535.');
      return;
    }
    if (!username.trim()) {
      setError('Username is required.');
      return;
    }
    if (!editingDevice && !password) {
      setError('Password is required for a new DVR device.');
      return;
    }
    if (!Number.isInteger(parsedChannels) || parsedChannels < 1 || parsedChannels > 32) {
      setError('Camera channels must be between 1 and 32.');
      return;
    }

    const payload: DvrDevicePayload = {
      name: name.trim(),
      host: host.trim(),
      http_port: parsedHttp,
      rtsp_port: parsedRtsp,
      username: username.trim(),
      channels: parsedChannels,
      default_stream: defaultStream,
    };
    if (password) {
      payload.password = password;
    }

    try {
      setSubmitting(true);
      await onSubmit(payload);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save DVR device.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SaModal
      open={open}
      variant="dialog"
      title={editingDevice ? 'Edit DVR Device' : 'Add Hikvision DVR'}
      subtitle={
        editingDevice
          ? `Update connection settings for ${editingDevice.name}`
          : 'Configure IP/hostname, ports, credentials, and camera channel count.'
      }
      onClose={onClose}
      closeDisabled={submitting}
      footer={
        <>
          <button
            type="button"
            className="sa-btn sa-btn-ghost"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="sa-dvr-device-form"
            className={`sa-btn sa-btn-primary${submitting ? ' sa-btn-busy' : ''}`}
            disabled={submitting}
          >
            <SaBusyLabel
              busy={submitting}
              idle={editingDevice ? 'Save changes' : 'Add DVR device'}
              busyText="Saving…"
            />
          </button>
        </>
      }
    >
      <form id="sa-dvr-device-form" onSubmit={(e) => void handleSubmit(e)}>
        {error ? (
          <div className="sa-error" role="alert" style={{ marginBottom: 12 }}>
            {error}
          </div>
        ) : null}

        <div className="sa-field">
          <label className="sa-label" htmlFor="dvr-name">
            Device name
          </label>
          <input
            id="dvr-name"
            className="sa-input"
            placeholder="e.g. Depot Gate DVR"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            disabled={submitting}
          />
        </div>

        <div className="sa-field">
          <label className="sa-label" htmlFor="dvr-host">
            IP address or hostname
          </label>
          <input
            id="dvr-host"
            className="sa-input sa-mono"
            placeholder="e.g. 192.168.1.100 or dvr.example.com"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            required
            disabled={submitting}
          />
        </div>

        <div className="sa-grid sa-grid-2">
          <div className="sa-field">
            <label className="sa-label" htmlFor="dvr-http-port">
              HTTP port
            </label>
            <input
              id="dvr-http-port"
              className="sa-input sa-mono"
              type="number"
              min={1}
              max={65535}
              value={httpPort}
              onChange={(e) => setHttpPort(e.target.value)}
              required
              disabled={submitting}
            />
          </div>

          <div className="sa-field">
            <label className="sa-label" htmlFor="dvr-rtsp-port">
              RTSP port
            </label>
            <input
              id="dvr-rtsp-port"
              className="sa-input sa-mono"
              type="number"
              min={1}
              max={65535}
              value={rtspPort}
              onChange={(e) => setRtspPort(e.target.value)}
              required
              disabled={submitting}
            />
          </div>
        </div>

        <div className="sa-grid sa-grid-2">
          <div className="sa-field">
            <label className="sa-label" htmlFor="dvr-username">
              Username
            </label>
            <input
              id="dvr-username"
              className="sa-input"
              placeholder="DVR username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="off"
              required
              disabled={submitting}
            />
          </div>

          <div className="sa-field">
            <label className="sa-label" htmlFor="dvr-password">
              {editingDevice ? 'Password (blank keeps current)' : 'Password'}
            </label>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                id="dvr-password"
                className="sa-input"
                type={showPassword ? 'text' : 'password'}
                placeholder={editingDevice ? '••••••••' : 'DVR password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                disabled={submitting}
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="sa-btn sa-btn-ghost"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{ padding: '0.5rem' }}
              >
                {showPassword ? <EyeOff size={15} aria-hidden /> : <Eye size={15} aria-hidden />}
              </button>
            </div>
          </div>
        </div>

        <div className="sa-grid sa-grid-2">
          <div className="sa-field">
            <label className="sa-label" htmlFor="dvr-channels">
              Camera channels
            </label>
            <input
              id="dvr-channels"
              className="sa-input sa-mono"
              type="number"
              min={1}
              max={32}
              value={channels}
              onChange={(e) => setChannels(e.target.value)}
              required
              disabled={submitting}
            />
          </div>

          <div className="sa-field">
            <label className="sa-label" htmlFor="dvr-stream">
              Default stream
            </label>
            <select
              id="dvr-stream"
              className="sa-select"
              value={defaultStream}
              onChange={(e) => setDefaultStream(e.target.value as DvrStreamType)}
              disabled={submitting}
            >
              <option value="sub">Substream (Faster)</option>
              <option value="main">Main Stream (HD)</option>
            </select>
          </div>
        </div>
      </form>
    </SaModal>
  );
}
