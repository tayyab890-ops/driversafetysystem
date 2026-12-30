/**
 * DriveGuard AI — Superadmin DVR Monitoring API Client
 * Uses the isolated platform superadmin JWT (dg_sa_access_token) and refresh flow.
 * Never exposes passwords or full RTSP URLs.
 */
import { superadminApi } from '@/lib/superadminApi';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export type DvrStreamType = 'main' | 'sub';
export type DvrConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'streaming'
  | 'error';

export interface DvrDevice {
  id: string;
  name: string;
  host: string;
  http_port: number;
  rtsp_port: number;
  username: string;
  has_password: boolean;
  channels: number;
  default_stream: DvrStreamType;
  is_connected: boolean;
  status: DvrConnectionState;
  is_streaming: boolean;
  active_channel?: number | null;
  active_stream?: DvrStreamType | null;
  error?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface DvrDevicePayload {
  name: string;
  host: string;
  http_port: number;
  rtsp_port: number;
  username: string;
  password?: string;
  channels: number;
  default_stream: DvrStreamType;
}

export interface DvrConnectResult {
  device_id: string;
  connected: boolean;
  status: DvrConnectionState;
  message: string;
  rtsp_reachable: boolean;
  http_reachable: boolean;
  ffmpeg_available: boolean;
  error?: string | null;
}

export interface DvrRuntimeStatus {
  device_id: string;
  status: DvrConnectionState;
  is_connected: boolean;
  is_streaming: boolean;
  active_channel?: number | null;
  active_stream?: DvrStreamType | null;
  error?: string | null;
  started_at?: string | null;
  frames_sent: number;
  ffmpeg_available: boolean;
}

export interface DvrHealth {
  ffmpeg_available: boolean;
  ffmpeg_source?: string | null;
  active_streams: number;
  supported_streams: DvrStreamType[];
}

async function dvrRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  const token = superadminApi.getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(url, {
      credentials: 'include',
      ...options,
      headers,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Network error';
    throw new Error(`Unable to reach platform DVR API (${msg}).`);
  }

  if (response.status === 401) {
    const refreshed = await superadminApi.refreshToken();
    if (refreshed) {
      headers.Authorization = `Bearer ${superadminApi.getAccessToken()}`;
      response = await fetch(url, {
        credentials: 'include',
        ...options,
        headers,
      });
    }
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    let detail = body.detail;
    if (Array.isArray(detail)) {
      detail = detail.map((e: { msg?: string }) => e.msg || 'Validation error').join(', ');
    }
    throw new Error(typeof detail === 'string' ? detail : `Request failed (${response.status})`);
  }

  return response.json() as Promise<T>;
}

export const dvrApi = {
  getHealth(): Promise<DvrHealth> {
    return dvrRequest<DvrHealth>('/api/dvr/health');
  },

  listDevices(): Promise<DvrDevice[]> {
    return dvrRequest<DvrDevice[]>('/api/dvr/devices');
  },

  createDevice(payload: DvrDevicePayload): Promise<DvrDevice> {
    return dvrRequest<DvrDevice>('/api/dvr/devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateDevice(deviceId: string, payload: Partial<DvrDevicePayload>): Promise<DvrDevice> {
    return dvrRequest<DvrDevice>(`/api/dvr/devices/${encodeURIComponent(deviceId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteDevice(deviceId: string): Promise<{ deleted: boolean; id: string }> {
    return dvrRequest(`/api/dvr/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    });
  },

  connectDevice(deviceId: string): Promise<DvrConnectResult> {
    return dvrRequest<DvrConnectResult>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}/connect`,
      { method: 'POST' },
    );
  },

  disconnectDevice(deviceId: string): Promise<DvrRuntimeStatus> {
    return dvrRequest<DvrRuntimeStatus>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}/disconnect`,
      { method: 'POST' },
    );
  },

  getDeviceStatus(deviceId: string): Promise<DvrRuntimeStatus> {
    return dvrRequest<DvrRuntimeStatus>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}/status`,
    );
  },

  stopStream(deviceId: string): Promise<DvrRuntimeStatus> {
    return dvrRequest<DvrRuntimeStatus>(
      `/api/dvr/devices/${encodeURIComponent(deviceId)}/stream/stop`,
      { method: 'POST' },
    );
  },

  getStreamUrl(deviceId: string, channel: number, stream: DvrStreamType, nonce: number): string {
    const token = superadminApi.getAccessToken() || '';
    const params = new URLSearchParams({
      channel: String(channel),
      stream,
      token,
      t: String(nonce),
    });
    return `${API_BASE_URL}/api/dvr/devices/${encodeURIComponent(deviceId)}/stream?${params.toString()}`;
  },
};
