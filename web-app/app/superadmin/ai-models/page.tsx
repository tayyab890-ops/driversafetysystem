'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';

type Modules = Record<string, boolean>;
type Thresholds = Record<string, number>;

export default function SuperadminAiModelsPage() {
  const [modules, setModules] = useState<Modules>({});
  const [thresholds, setThresholds] = useState<Thresholds>({});
  const [runtime, setRuntime] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.getAiStatus();
      const cfg = res.config as {
        modules?: Modules;
        thresholds?: Thresholds;
      };
      setModules(cfg.modules || {});
      setThresholds(cfg.thresholds || {});
      setRuntime(res.runtime);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load AI config');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = (key: string) => {
    setModules((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setThreshold = (key: string, value: number) => {
    setThresholds((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    try {
      setSaving(true);
      setError('');
      setMessage('');
      await superadminApi.patchAiConfig({ modules, thresholds });
      setMessage('AI engine configuration saved.');
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const moduleRows: Array<{ key: string; label: string; hint: string }> = [
    { key: 'drowsinessEnabled', label: 'Drowsiness (EAR / MAR)', hint: 'MediaPipe eyelid & yawn rules' },
    { key: 'distractionEnabled', label: 'Distraction (head pose)', hint: 'Yaw / pitch looking-away' },
    { key: 'phoneDetectionEnabled', label: 'Phone object detection', hint: 'YOLOv8 cell-phone class' },
    { key: 'weaponDetectionEnabled', label: 'Weapon / threat detection', hint: 'ThreatDetector weights or sim' },
    { key: 'accidentDetectionEnabled', label: 'Accident / collision rules', hint: 'Mobile IMU + GPS thresholds' },
    { key: 'devSimulationEnabled', label: 'Dev simulation mode', hint: 'Allow weapon_alert demo scenarios' },
  ];

  const thresholdRows: Array<{ key: string; label: string; step: number }> = [
    { key: 'earDrowsinessThreshold', label: 'EAR drowsiness threshold', step: 0.005 },
    { key: 'marYawnThreshold', label: 'MAR yawn threshold', step: 0.01 },
    { key: 'headPitchDownwardThreshold', label: 'Head pitch down (°)', step: 0.5 },
    { key: 'headYawOffroadThreshold', label: 'Head yaw off-road (°)', step: 0.5 },
    { key: 'phoneConfidence', label: 'Phone YOLO confidence', step: 0.01 },
    { key: 'phoneMinVisibleMs', label: 'Phone min visible (ms)', step: 50 },
    { key: 'weaponConfidence', label: 'Weapon confidence', step: 0.01 },
    { key: 'weaponMinFrames', label: 'Weapon min frames', step: 1 },
    { key: 'accidentGForceThreshold', label: 'Accident g-force', step: 0.1 },
    { key: 'accidentSpeedDropKmh', label: 'Accident speed drop (km/h)', step: 1 },
  ];

  const runtimeModules = (runtime?.modules || {}) as Record<
    string,
    { available?: boolean; label?: string; note?: string }
  >;

  return (
    <>
      <div className="sa-page-header">
        <div>
          <h1>AI Engine</h1>
          <p>
            Enable modules and tune live thresholds for drowsiness, distraction, phone YOLO, weapon detection,
            and accident IMU rules.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="sa-btn" onClick={load} disabled={loading}>
            <RefreshCw size={14} />
            Refresh
          </button>
          <button type="button" className="sa-btn sa-btn-primary" onClick={save} disabled={saving}>
            <Save size={14} />
            Save changes
          </button>
        </div>
      </div>

      {error && <div className="sa-error" style={{ marginBottom: 12 }}>{error}</div>}
      {message && <div className="sa-success" style={{ marginBottom: 12 }}>{message}</div>}

      <div className="sa-grid sa-grid-2" style={{ marginBottom: 16 }}>
        <div className="sa-card">
          <h3>Module Toggles</h3>
          {moduleRows.map((row) => (
            <div className="sa-switch-row" key={row.key}>
              <div>
                <div style={{ fontWeight: 600 }}>{row.label}</div>
                <div className="sa-muted">{row.hint}</div>
              </div>
              <button
                type="button"
                className={`sa-switch ${modules[row.key] ? 'on' : ''}`}
                onClick={() => toggle(row.key)}
                aria-pressed={!!modules[row.key]}
                aria-label={row.label}
              >
                <span />
              </button>
            </div>
          ))}
        </div>

        <div className="sa-card">
          <h3>Runtime Status</h3>
          {Object.entries(runtimeModules).map(([key, mod]) => (
            <div className="sa-switch-row" key={key}>
              <div>
                <div style={{ fontWeight: 600 }}>{mod.label || key}</div>
                {mod.note && <div className="sa-muted">{mod.note}</div>}
              </div>
              <span className={`sa-badge ${mod.available ? 'sa-badge-ok' : 'sa-badge-warn'}`}>
                {mod.available ? 'available' : 'unavailable'}
              </span>
            </div>
          ))}
          {!Object.keys(runtimeModules).length && (
            <div className="sa-empty">{loading ? 'Loading…' : 'No runtime info.'}</div>
          )}
          {Array.isArray(runtime?.modelFiles) && (
            <div className="sa-muted sa-mono" style={{ marginTop: 12 }}>
              Weights: {(runtime.modelFiles as string[]).join(', ') || 'none'}
            </div>
          )}
        </div>
      </div>

      <div className="sa-card">
        <h3>Thresholds</h3>
        <div className="sa-grid sa-grid-2">
          {thresholdRows.map((row) => (
            <div key={row.key}>
              <label className="sa-label" htmlFor={row.key}>{row.label}</label>
              <input
                id={row.key}
                className="sa-input"
                type="number"
                step={row.step}
                value={thresholds[row.key] ?? ''}
                onChange={(e) => setThreshold(row.key, Number(e.target.value))}
              />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
