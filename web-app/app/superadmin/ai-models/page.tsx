'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Save, ExternalLink } from 'lucide-react';
import { superadminApi } from '@/lib/superadminApi';
import { ConfigInfoTip, type ConfigGuide } from '@/components/superadmin/ConfigInfoTip';
import { AiLiveLab } from '@/components/superadmin/AiLiveLab';
import { SaBusyLabel, SaModal } from '../components/SaModal';

type Modules = Record<string, boolean>;
type Thresholds = Record<string, number>;
type TabId = 'config' | 'lab';
type LeaveAction = { type: 'tab'; tab: TabId } | { type: 'refresh' } | null;

function snapshotEqual(a: Modules | Thresholds, b: Modules | Thresholds): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

type RuntimeModule = {
  available?: boolean;
  label?: string;
  note?: string;
  modelFiles?: string[];
  source?: string;
  classes?: string[];
  isSimulation?: boolean;
};

const MODULE_GUIDES: Record<string, ConfigGuide> = {
  drowsinessEnabled: {
    summary: 'Uses MediaPipe eye/mouth geometry (EAR / MAR) to detect prolonged eye closure and yawns.',
    recommended: 'ON for production monitoring',
    tips: ['Does not detect phones or weapons.', 'Tune EAR threshold if glasses cause false closes.'],
    link: {
      href: 'https://mediapipe.readthedocs.io/en/latest/solutions/face_mesh.html',
      label: 'MediaPipe Face Mesh guide',
    },
  },
  distractionEnabled: {
    summary: 'Flags looking aside / looking down from a calibrated neutral head pose.',
    recommended: 'ON',
    tips: [
      'Looking down alone is distraction (LOOKING DOWN), not a phone object alert.',
      'Calibrates in the first ~15 forward-facing frames.',
    ],
  },
  phoneDetectionEnabled: {
    summary: 'YOLOv8n COCO cell-phone object detector on the same camera frames.',
    recommended: 'ON once yolov8n.pt is present',
    tips: ['Catches face-forward phone use that head-pose misses.', 'Needs ultralytics + yolov8n.pt.'],
    link: {
      href: 'https://docs.ultralytics.com/models/yolov8/',
      label: 'Ultralytics YOLOv8 docs',
    },
  },
  weaponDetectionEnabled: {
    summary: 'Dedicated weapon YOLO (Gun / knife / grenade / explosion). Real weights only — no simulation.',
    recommended: 'ON when weapon_yolov8n.pt is loaded',
    tips: [
      'Every hit requires human verification.',
      'Cabin lighting and angle affect accuracy — treat as a candidate, not proof.',
    ],
    link: {
      href: 'https://huggingface.co/Subh775/Threat-Detection-YOLOv8n',
      label: 'Weapon model card (Hugging Face)',
    },
  },
  accidentDetectionEnabled: {
    summary: 'Mobile IMU / GPS collision rules (Order 3). Not camera vision.',
    recommended: 'ON for mobile builds that ship sensors',
    tips: ['Tune g-force and speed-drop after device testing.', 'Web live lab does not exercise accident sensors.'],
  },
  devSimulationEnabled: {
    summary: 'Optional drowsy/distracted EAR-pitch helpers for UI testing only. Never fabricates weapon detections.',
    recommended: 'OFF in production',
    tips: ['Weapon simulation was removed by design.', 'Prefer the Live Test tab with a real camera.'],
  },
};

const THRESHOLD_GUIDES: Record<string, ConfigGuide> = {
  earDrowsinessThreshold: {
    summary: 'Eye Aspect Ratio below this (for long enough) counts as drowsy. Typical open eyes ~0.25–0.32.',
    recommended: '0.18',
    range: '0.05 – 0.40',
    lowerMeans: 'More sensitive — alerts sooner / more false drowsiness.',
    higherMeans: 'Less sensitive — may miss mild eye closure.',
    tips: ['Recalibrate after major camera angle changes.', 'Glasses/glare can lower measured EAR.'],
  },
  marYawnThreshold: {
    summary: 'Mouth Aspect Ratio above this flags a yawn / fatigue signal.',
    recommended: '0.55',
    range: '0.20 – 1.0',
    lowerMeans: 'More yawn alerts (talking may false-trigger).',
    higherMeans: 'Only wide-open mouth counts.',
  },
  headPitchDownwardThreshold: {
    summary: 'Pitch deviation (degrees) from calibrated neutral that counts as looking down.',
    recommended: '-18° (more negative = further down)',
    range: '-45 – -5',
    lowerMeans: 'Need a deeper look-down before alerting.',
    higherMeans: 'Alerts on smaller downward glances.',
    tips: ['This is distraction only — phone YOLO is separate.'],
  },
  headYawOffroadThreshold: {
    summary: 'Absolute yaw deviation (degrees) from neutral that counts as looking aside.',
    recommended: '22°',
    range: '5 – 60',
    lowerMeans: 'Alerts on smaller head turns.',
    higherMeans: 'Allows more natural shoulder checks.',
  },
  phoneConfidence: {
    summary: 'Minimum YOLO confidence to accept a cell-phone box.',
    recommended: '0.45',
    range: '0.20 – 0.95',
    lowerMeans: 'More detections, more false phones.',
    higherMeans: 'Fewer detections; may miss distant phones.',
    link: {
      href: 'https://docs.ultralytics.com/modes/predict/',
      label: 'YOLO predict / confidence guide',
    },
  },
  phoneMinVisibleMs: {
    summary: 'How long a phone box must stay visible before raising a phone alert.',
    recommended: '1000 ms',
    range: '300 – 5000 ms',
    lowerMeans: 'Faster alerts, more flicker false positives.',
    higherMeans: 'More stable, slightly delayed alerts.',
  },
  weaponConfidence: {
    summary: 'Minimum weapon YOLO confidence before a candidate is considered.',
    recommended: '0.60',
    range: '0.30 – 0.99',
    lowerMeans: 'More candidates (higher false alarm risk).',
    higherMeans: 'Stricter — may miss partially occluded guns/knives.',
    tips: ['Always requiresVerification=true regardless of confidence.'],
    link: {
      href: 'https://huggingface.co/Subh775/Threat-Detection-YOLOv8n',
      label: 'Model metrics & classes',
    },
  },
  weaponMinFrames: {
    summary: 'Sustained hit frames (≈0.8–1.0s at ~8–12 FPS) before a weapon alert fires.',
    recommended: '8 frames',
    range: '1 – 60',
    lowerMeans: 'Faster alerts, noisier.',
    higherMeans: 'More confirmation time, fewer flashes.',
  },
  accidentGForceThreshold: {
    summary: 'Peak accelerometer magnitude (g) that contributes to a possible collision.',
    recommended: '2.5 – 4.0 g (device-dependent)',
    range: '1.5 – 10',
    lowerMeans: 'More sensitive to bumps / phone drops.',
    higherMeans: 'Only hard impacts.',
    tips: ['Tune on a real phone; emulator is unreliable.'],
  },
  accidentSpeedDropKmh: {
    summary: 'Sudden GPS speed drop (km/h) that strengthens a collision hypothesis.',
    recommended: '20 – 30 km/h within a few seconds',
    range: '5 – 80',
    lowerMeans: 'Triggers on milder slowdowns.',
    higherMeans: 'Needs a sharper stop.',
  },
};

export default function SuperadminAiModelsPage() {
  const [tab, setTab] = useState<TabId>('config');
  const [modules, setModules] = useState<Modules>({});
  const [thresholds, setThresholds] = useState<Thresholds>({});
  const [savedModules, setSavedModules] = useState<Modules>({});
  const [savedThresholds, setSavedThresholds] = useState<Thresholds>({});
  const [runtime, setRuntime] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [leaveAction, setLeaveAction] = useState<LeaveAction>(null);

  const isDirty = useMemo(
    () => !snapshotEqual(modules, savedModules) || !snapshotEqual(thresholds, savedThresholds),
    [modules, savedModules, thresholds, savedThresholds],
  );

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await superadminApi.getAiStatus();
      const cfg = res.config as {
        modules?: Modules;
        thresholds?: Thresholds;
      };
      const nextModules = cfg.modules || {};
      const nextThresholds = cfg.thresholds || {};
      setModules(nextModules);
      setThresholds(nextThresholds);
      setSavedModules(nextModules);
      setSavedThresholds(nextThresholds);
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

  // Browser refresh / close, and in-app link clicks away from this page
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      if (!href.startsWith('/') || href.startsWith('/superadmin/ai-models')) return;
      if (!window.confirm('You have unsaved AI config changes. Leave this page and discard them?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onDocClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onDocClick, true);
    };
  }, [isDirty]);

  const discardChanges = useCallback(() => {
    setModules(savedModules);
    setThresholds(savedThresholds);
    setMessage('');
    setError('');
  }, [savedModules, savedThresholds]);

  const requestTab = (next: TabId) => {
    if (next === tab) return;
    if (isDirty) {
      setLeaveAction({ type: 'tab', tab: next });
      return;
    }
    setTab(next);
  };

  const requestRefresh = () => {
    if (isDirty) {
      setLeaveAction({ type: 'refresh' });
      return;
    }
    void load();
  };

  const confirmLeaveSave = async () => {
    const action = leaveAction;
    setLeaveAction(null);
    const ok = await save(false);
    if (!ok || !action) return;
    if (action.type === 'tab') setTab(action.tab);
    if (action.type === 'refresh') await load();
  };

  const confirmLeaveDiscard = async () => {
    const action = leaveAction;
    setLeaveAction(null);
    discardChanges();
    if (!action) return;
    if (action.type === 'tab') setTab(action.tab);
    if (action.type === 'refresh') await load();
  };

  const toggle = (key: string) => {
    setModules((prev) => ({ ...prev, [key]: !prev[key] }));
    setMessage('');
  };

  const setThreshold = (key: string, value: number) => {
    setThresholds((prev) => ({ ...prev, [key]: value }));
    setMessage('');
  };

  const save = async (showSuccess = true): Promise<boolean> => {
    try {
      setSaving(true);
      setError('');
      if (showSuccess) setMessage('');
      await superadminApi.patchAiConfig({ modules, thresholds });
      setSavedModules(modules);
      setSavedThresholds(thresholds);
      if (showSuccess) {
        setMessage('AI engine configuration saved. Start Live Test again to use these thresholds.');
      }
      // Refresh runtime only — do not wipe in-progress edits via full reload race
      try {
        const res = await superadminApi.getAiStatus();
        setRuntime(res.runtime);
        const cfg = res.config as { modules?: Modules; thresholds?: Thresholds };
        const nextModules = cfg.modules || modules;
        const nextThresholds = cfg.thresholds || thresholds;
        setModules(nextModules);
        setThresholds(nextThresholds);
        setSavedModules(nextModules);
        setSavedThresholds(nextThresholds);
      } catch {
        /* keep local saved snapshot */
      }
      return true;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save failed');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const moduleRows: Array<{ key: string; label: string; hint: string }> = [
    { key: 'drowsinessEnabled', label: 'Drowsiness (EAR / MAR)', hint: 'MediaPipe eyelid & yawn rules' },
    { key: 'distractionEnabled', label: 'Distraction (head pose)', hint: 'Yaw / pitch looking-away / looking-down' },
    { key: 'phoneDetectionEnabled', label: 'Phone object detection', hint: 'YOLOv8n COCO cell-phone — real boxes only' },
    { key: 'weaponDetectionEnabled', label: 'Weapon / threat detection', hint: 'Dedicated weapon YOLO — real weights only' },
    { key: 'accidentDetectionEnabled', label: 'Accident / collision rules', hint: 'Mobile IMU + GPS thresholds (Order 3)' },
    {
      key: 'devSimulationEnabled',
      label: 'Dev face-scenario helpers',
      hint: 'Optional drowsy/distracted overrides only — never fakes weapons',
    },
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

  const runtimeModules = (runtime?.modules || {}) as Record<string, RuntimeModule>;
  const weaponRuntime = runtimeModules.weaponDetection;
  const phoneRuntime = runtimeModules.phoneDetection;

  return (
    <>
      {isDirty && (
        <div className="sa-dirty-bar" role="status">
          <span className="sa-dirty-bar-text">Unsaved AI config changes</span>
          <div className="sa-dirty-bar-actions">
            <button
              type="button"
              className="sa-btn"
              onClick={discardChanges}
              disabled={saving}
            >
              Discard
            </button>
            <button
              type="button"
              className={`sa-btn sa-btn-primary${saving ? ' sa-btn-busy' : ''}`}
              onClick={() => void save()}
              disabled={saving}
            >
              <SaBusyLabel
                busy={saving}
                idle={
                  <>
                    <Save size={14} aria-hidden />
                    Save changes
                  </>
                }
                busyText="Saving…"
              />
            </button>
          </div>
        </div>
      )}

      <div className="sa-page-header">
        <div>
          <h1>AI Engine</h1>
          <p>
            Platform module toggles and thresholds from live config. Live Test uses the AI Lab
            WebSocket without creating a drive session.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="sa-btn" onClick={requestRefresh} disabled={loading || saving}>
            <SaBusyLabel
              busy={loading}
              idle={
                <>
                  <RefreshCw size={14} aria-hidden />
                  Refresh
                </>
              }
              busyText="Loading…"
            />
          </button>
        </div>
      </div>

      <div className="sa-tabs" role="tablist" aria-label="AI Engine sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'config'}
          className={`sa-tab ${tab === 'config' ? 'active' : ''}`}
          onClick={() => requestTab('config')}
        >
          Configuration
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'lab'}
          className={`sa-tab ${tab === 'lab' ? 'active' : ''}`}
          onClick={() => requestTab('lab')}
        >
          Live Test
          {isDirty && tab === 'config' ? ' •' : ''}
        </button>
      </div>

      {error && <div className="sa-error" style={{ marginBottom: 12 }}>{error}</div>}
      {message && <div className="sa-success" style={{ marginBottom: 12 }}>{message}</div>}

      <SaModal
        open={Boolean(leaveAction)}
        variant="dialog"
        title="Unsaved changes"
        onClose={() => {
          if (saving) return;
          setLeaveAction(null);
        }}
        closeDisabled={saving}
        footer={
          <>
            <button type="button" className="sa-btn" onClick={() => setLeaveAction(null)} disabled={saving}>
              Keep editing
            </button>
            <button type="button" className="sa-btn" onClick={() => void confirmLeaveDiscard()} disabled={saving}>
              Discard
            </button>
            <button
              type="button"
              className={`sa-btn sa-btn-primary${saving ? ' sa-btn-busy' : ''}`}
              onClick={() => void confirmLeaveSave()}
              disabled={saving}
            >
              <SaBusyLabel busy={saving} idle={<>Save & continue</>} busyText="Saving…" />
            </button>
          </>
        }
      >
        <p className="sa-muted" style={{ margin: 0 }}>
          You changed AI modules or thresholds. Save them before leaving, or discard to keep the last
          saved config.
        </p>
      </SaModal>

      {tab === 'lab' ? (
        <AiLiveLab />
      ) : (
        <>
          <div className="sa-grid sa-grid-2" style={{ marginBottom: 16 }}>
            <div className="sa-card">
              <h3>Module Toggles</h3>
              {moduleRows.map((row) => (
                <div className="sa-switch-row" key={row.key}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {row.label}
                        {MODULE_GUIDES[row.key] && (
                          <ConfigInfoTip guide={MODULE_GUIDES[row.key]} label={row.label} />
                        )}
                      </div>
                      <div className="sa-muted">{row.hint}</div>
                    </div>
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
                    {Array.isArray(mod.modelFiles) && mod.modelFiles.length > 0 && (
                      <div className="sa-muted sa-mono" style={{ marginTop: 4 }}>
                        {mod.modelFiles.join(', ')}
                      </div>
                    )}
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
                  Weights dir files: {(runtime.modelFiles as string[]).join(', ') || 'none'}
                </div>
              )}
            </div>
          </div>

          <div className="sa-grid sa-grid-2" style={{ marginBottom: 16 }}>
            <div className="sa-card">
              <h3>Weapon model (Order 2)</h3>
              <p className="sa-muted" style={{ marginBottom: 10 }}>
                Dedicated checkpoint — not COCO yolov8n. Defaults: confidence ≥ 0.60, ~8 frames / 0.9s.
                Alerts always set <code>requiresVerification: true</code>. Mobile Drive Mode hears these
                from the server stream (Live Test uses the same weights).
              </p>
              <div className="sa-switch-row">
                <div>
                  <div style={{ fontWeight: 600 }}>File</div>
                  <div className="sa-muted sa-mono">
                    {(weaponRuntime?.modelFiles && weaponRuntime.modelFiles[0]) || 'weapon_yolov8n.pt'}
                  </div>
                </div>
                <span className={`sa-badge ${weaponRuntime?.available ? 'sa-badge-ok' : 'sa-badge-warn'}`}>
                  {weaponRuntime?.available ? 'real weights loaded' : 'missing weights'}
                </span>
              </div>
              {weaponRuntime?.classes && (
                <div style={{ marginTop: 8 }}>
                  <div className="sa-label">Classes</div>
                  <div className="sa-muted">{weaponRuntime.classes.join(' · ')}</div>
                </div>
              )}
              {weaponRuntime?.source && (
                <a
                  href={weaponRuntime.source}
                  target="_blank"
                  rel="noreferrer"
                  className="sa-btn"
                  style={{ marginTop: 12, display: 'inline-flex', gap: 6, alignItems: 'center' }}
                >
                  <ExternalLink size={14} />
                  Hugging Face model card
                </a>
              )}
            </div>

            <div className="sa-card">
              <h3>Phone model (Order 1)</h3>
              <p className="sa-muted" style={{ marginBottom: 10 }}>
                Separate from weapon YOLO. Uses COCO cell-phone class on yolov8n.pt.
              </p>
              <div className="sa-switch-row">
                <div>
                  <div style={{ fontWeight: 600 }}>File</div>
                  <div className="sa-muted sa-mono">
                    {(phoneRuntime?.modelFiles && phoneRuntime.modelFiles[0]) || 'yolov8n.pt'}
                  </div>
                </div>
                <span className={`sa-badge ${phoneRuntime?.available ? 'sa-badge-ok' : 'sa-badge-warn'}`}>
                  {phoneRuntime?.available ? 'available' : 'unavailable'}
                </span>
              </div>
              <div className="sa-muted" style={{ marginTop: 10 }}>
                After saving thresholds, open the Live Test tab to verify without a drive session.
              </div>
            </div>
          </div>

          <div className="sa-card">
            <h3>Thresholds</h3>
            <p className="sa-muted" style={{ marginBottom: 12 }}>
              Click the <strong>i</strong> icon next to each field for recommended values, what lower/higher means,
              and guide links.
            </p>
            <div className="sa-grid sa-grid-2">
              {thresholdRows.map((row) => (
                <div key={row.key}>
                  <div className="sa-label-row">
                    <label className="sa-label" htmlFor={row.key} style={{ marginBottom: 0 }}>
                      {row.label}
                    </label>
                    {THRESHOLD_GUIDES[row.key] && (
                      <ConfigInfoTip guide={THRESHOLD_GUIDES[row.key]} label={row.label} />
                    )}
                  </div>
                  <input
                    id={row.key}
                    className="sa-input"
                    type="number"
                    step={row.step}
                    value={thresholds[row.key] ?? ''}
                    onChange={(e) => setThreshold(row.key, Number(e.target.value))}
                  />
                  {THRESHOLD_GUIDES[row.key]?.recommended && (
                    <div className="sa-muted" style={{ marginTop: 4, fontSize: 12 }}>
                      Rec: {THRESHOLD_GUIDES[row.key].recommended}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}
