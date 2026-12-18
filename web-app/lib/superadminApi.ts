/**
 * DriveGuard AI — Platform Superadmin API Client
 * Completely isolated from tenant fleet/driver tokens.
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export interface SuperadminProfile {
  id: string;
  name: string;
  email: string;
  role: 'superadmin';
  is_active: boolean;
  must_change_password: boolean;
  last_login_at?: string | null;
}

export interface SuperadminAuthResponse {
  access_token: string;
  refresh_token?: string | null;
  token_type: string;
  user: SuperadminProfile;
}

class SuperadminApiClient {
  private accessToken: string | null = null;

  public getAccessToken(): string | null {
    if (this.accessToken) return this.accessToken;
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('dg_sa_access_token');
  }

  public setAccessToken(token: string): void {
    this.accessToken = token;
    if (typeof window === 'undefined') return;
    localStorage.setItem('dg_sa_access_token', token);
  }

  public clearTokens(): void {
    this.accessToken = null;
    if (typeof window === 'undefined') return;
    localStorage.removeItem('dg_sa_access_token');
    localStorage.removeItem('dg_sa_user');
    window.dispatchEvent(new CustomEvent('dg-sa-session-cleared'));
  }

  public hasToken(): boolean {
    return !!this.getAccessToken();
  }

  public setUser(user: SuperadminProfile): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem('dg_sa_user', JSON.stringify(user));
  }

  public getCachedUser(): SuperadminProfile | null {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem('dg_sa_user');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as SuperadminProfile;
    } catch {
      return null;
    }
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };
    const token = this.getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetch(url, { credentials: 'include', ...options, headers });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new Error(`Unable to reach platform API (${msg}).`);
    }

    if (
      response.status === 401 &&
      !endpoint.includes('/superadmin/auth/login') &&
      !endpoint.includes('/superadmin/auth/refresh')
    ) {
      const refreshed = await this.refreshToken();
      if (refreshed) {
        headers.Authorization = `Bearer ${this.getAccessToken()}`;
        response = await fetch(url, { credentials: 'include', ...options, headers });
      }
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      let detail = errData.detail;
      if (Array.isArray(detail)) {
        detail = detail.map((e: { msg?: string }) => e.msg || 'Validation error').join(', ');
      }
      throw new Error(detail || `Request failed (${response.status})`);
    }

    if (response.status === 204) return undefined as T;
    return response.json();
  }

  public async refreshToken(): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/superadmin/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        this.clearTokens();
        return false;
      }
      const data: SuperadminAuthResponse = await res.json();
      this.setAccessToken(data.access_token);
      this.setUser(data.user);
      return true;
    } catch {
      this.clearTokens();
      return false;
    }
  }

  public async login(email: string, password: string): Promise<SuperadminAuthResponse> {
    const data = await this.request<SuperadminAuthResponse>('/api/superadmin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, platform: 'web', device_id: 'web-control-plane' }),
    });
    this.setAccessToken(data.access_token);
    this.setUser(data.user);
    return data;
  }

  public async logout(): Promise<void> {
    await fetch(`${API_BASE_URL}/api/superadmin/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }).catch(() => {});
    this.clearTokens();
  }

  public async me(): Promise<SuperadminProfile> {
    const user = await this.request<SuperadminProfile>('/api/superadmin/auth/me');
    this.setUser(user);
    return user;
  }

  public changePassword(current_password: string, new_password: string) {
    return this.request<{ message: string }>('/api/superadmin/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    });
  }

  public getDashboard() {
    return this.request<Record<string, unknown>>('/api/superadmin/dashboard');
  }

  public listOrganizations(params: Record<string, string | number | undefined> = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') q.set(k, String(v));
    });
    return this.request<{
      organizations: Record<string, unknown>[];
      total: number;
      page: number;
      pages: number;
    }>(`/api/superadmin/organizations?${q.toString()}`);
  }

  public getOrganization(id: string) {
    return this.request<Record<string, unknown>>(`/api/superadmin/organizations/${id}`);
  }

  public patchOrganization(id: string, body: Record<string, unknown>) {
    return this.request<Record<string, unknown>>(`/api/superadmin/organizations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  public deleteOrganization(id: string) {
    return this.request<{ deleted: boolean; id: string; membersDetached?: number }>(
      `/api/superadmin/organizations/${id}`,
      { method: 'DELETE' },
    );
  }

  public listUsers(params: Record<string, string | number | boolean | undefined> = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') q.set(k, String(v));
    });
    return this.request<{
      users: Record<string, unknown>[];
      total: number;
      page: number;
      pages: number;
    }>(`/api/superadmin/users?${q.toString()}`);
  }

  public getUser(id: string) {
    return this.request<Record<string, unknown>>(`/api/superadmin/users/${id}`);
  }

  public patchUser(id: string, body: Record<string, unknown>) {
    return this.request<Record<string, unknown>>(`/api/superadmin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  public deleteUser(id: string) {
    return this.request<{ deleted: boolean; id: string }>(`/api/superadmin/users/${id}`, {
      method: 'DELETE',
    });
  }

  public resetUserPassword(
    id: string,
    opts: { temporary_password?: string; send_email?: boolean } = {},
  ) {
    return this.request<{
      id: string;
      temporaryPassword: string;
      mustChangePassword: boolean;
      emailSent?: boolean;
      emailMode?: string;
      emailStatus?: string;
    }>(`/api/superadmin/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({
        temporary_password: opts.temporary_password || null,
        send_email: Boolean(opts.send_email),
      }),
    });
  }

  public listInvoices(params: Record<string, string | number | undefined> = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') q.set(k, String(v));
    });
    return this.request<{
      invoices: Record<string, unknown>[];
      total: number;
      page: number;
      pages: number;
      pendingCount: number;
    }>(`/api/superadmin/billing/invoices?${q.toString()}`);
  }

  public verifyInvoice(id: string, approved: boolean, rejection_reason?: string) {
    return this.request<Record<string, unknown>>(
      `/api/superadmin/billing/invoices/${id}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({ approved, rejection_reason }),
      }
    );
  }

  public getAiStatus() {
    return this.request<{ config: Record<string, unknown>; runtime: Record<string, unknown> }>(
      '/api/superadmin/ai/status'
    );
  }

  public getAiConfig() {
    return this.request<Record<string, unknown>>('/api/superadmin/ai/config');
  }

  public patchAiConfig(body: Record<string, unknown>) {
    return this.request<Record<string, unknown>>('/api/superadmin/ai/config', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  public getHealth() {
    return this.request<Record<string, unknown>>('/api/superadmin/health');
  }

  public listAlerts(params: Record<string, string | number | undefined> = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') q.set(k, String(v));
    });
    return this.request<{
      alerts: Record<string, unknown>[];
      total: number;
      page: number;
      pages: number;
    }>(`/api/superadmin/alerts?${q.toString()}`);
  }

  public listAuditLogs(params: Record<string, string | number | undefined> = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== 'all') q.set(k, String(v));
    });
    return this.request<{
      logs: Record<string, unknown>[];
      total: number;
      page: number;
      pages: number;
    }>(`/api/superadmin/audit-logs?${q.toString()}`);
  }
}

export const superadminApi = new SuperadminApiClient();
