import type {
  Account,
  ConsentRecord,
  DeviceSession,
  RegisterPendingResponse,
} from '../domain/types';
import {
  TransportHttpError,
  type AuthResponsePayload,
  type BackendTransport,
} from '../seams/backendTransport';
import type { DevicePlatform } from '../seams/devicePlatform';
import type { OAuthIdentity } from '../seams/oauthIdentity';

const VAULT_ACCESS_TOKEN = 'dg_access_token';
const VAULT_REFRESH_TOKEN = 'dg_refresh_token';
const VAULT_DEVICE_ID = 'dg_device_id';
const VAULT_ACCOUNT = 'dg_account_cache';
const VAULT_ONBOARDING = 'dg_onboarding_done';
const VAULT_CONSENT = 'dg_biometric_consent';

export type AuthListener = (session: DeviceSession | null) => void;

export class AuthSession {
  private session: DeviceSession | null = null;
  private listeners = new Set<AuthListener>();
  private refreshPromise: Promise<DeviceSession | null> | null = null;
  private hydrated = false;

  private readonly transport: BackendTransport;
  private readonly platform: DevicePlatform;
  private readonly oauth: OAuthIdentity;

  constructor(
    transport: BackendTransport,
    platform: DevicePlatform,
    oauth: OAuthIdentity,
  ) {
    this.transport = transport;
    this.platform = platform;
    this.oauth = oauth;
  }

  getSession(): DeviceSession | null {
    return this.session;
  }

  isHydrated(): boolean {
    return this.hydrated;
  }

  subscribe(listener: AuthListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn(this.session));
  }

  private async ensureDeviceId(): Promise<string> {
    const existing = await this.platform.vaultGet(VAULT_DEVICE_ID);
    if (existing) return existing;
    const generated = `mob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await this.platform.vaultSet(VAULT_DEVICE_ID, generated);
    return generated;
  }

  private async persistSession(payload: AuthResponsePayload, deviceId: string): Promise<DeviceSession> {
    const next: DeviceSession = {
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      deviceId,
      account: payload.account,
    };
    this.session = next;
    await Promise.all([
      this.platform.vaultSet(VAULT_ACCESS_TOKEN, next.accessToken),
      this.platform.vaultSet(VAULT_REFRESH_TOKEN, next.refreshToken),
      this.platform.vaultSet(VAULT_ACCOUNT, JSON.stringify(next.account)),
    ]);
    this.notify();
    return next;
  }

  private async clearVaultSession(): Promise<void> {
    this.session = null;
    await Promise.all([
      this.platform.vaultDelete(VAULT_ACCESS_TOKEN),
      this.platform.vaultDelete(VAULT_REFRESH_TOKEN),
      this.platform.vaultDelete(VAULT_ACCOUNT),
    ]);
    this.notify();
  }

  async hasCompletedOnboarding(): Promise<boolean> {
    return (await this.platform.vaultGet(VAULT_ONBOARDING)) === 'true';
  }

  async markOnboardingCompleted(): Promise<void> {
    await this.platform.vaultSet(VAULT_ONBOARDING, 'true');
  }

  async getStoredConsent(): Promise<ConsentRecord | null> {
    const raw = await this.platform.vaultGet(VAULT_CONSENT);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as ConsentRecord;
    } catch {
      return null;
    }
  }

  async recordConsent(consent: ConsentRecord): Promise<void> {
    await this.platform.vaultSet(VAULT_CONSENT, JSON.stringify(consent));
    if (this.session && (await this.platform.isOnline())) {
      await this.authenticatedCall((token) => this.transport.recordConsent(token, consent)).catch(() => {
        // Consent remains safely cached locally if offline or backend pending
      });
    }
  }

  async hydrate(): Promise<DeviceSession | null> {
    const [accessToken, refreshToken, rawAccount, deviceId] = await Promise.all([
      this.platform.vaultGet(VAULT_ACCESS_TOKEN),
      this.platform.vaultGet(VAULT_REFRESH_TOKEN),
      this.platform.vaultGet(VAULT_ACCOUNT),
      this.ensureDeviceId(),
    ]);

    if (!accessToken || !refreshToken || !rawAccount) {
      this.session = null;
      this.hydrated = true;
      this.notify();
      return null;
    }

    let cachedAccount: Account;
    try {
      cachedAccount = JSON.parse(rawAccount) as Account;
    } catch {
      await this.clearVaultSession();
      this.hydrated = true;
      return null;
    }

    this.session = {
      accessToken,
      refreshToken,
      deviceId,
      account: cachedAccount,
    };

    const online = await this.platform.isOnline();
    if (online) {
      try {
        const freshAccount = await this.authenticatedCall((token) => this.transport.getMe(token));
        if (this.session) {
          this.session = { ...this.session, account: freshAccount };
          await this.platform.vaultSet(VAULT_ACCOUNT, JSON.stringify(freshAccount));
        }
      } catch (err) {
        if (err instanceof TransportHttpError && (err.status === 401 || err.status === 403)) {
          await this.clearVaultSession();
        }
        // Network errors keep offline cached session so Drivers can still operate in dead zones
      }
    }

    this.hydrated = true;
    this.notify();
    return this.session;
  }

  async signInWithPassword(email: string, password: string): Promise<DeviceSession> {
    const deviceId = await this.ensureDeviceId();
    const payload = await this.transport.loginWithPassword(email, password, deviceId);
    return this.persistSession(payload, deviceId);
  }

  async isAppleSignInAvailable(): Promise<boolean> {
    return this.oauth.isAppleSignInAvailable();
  }

  async signInWithGoogle(): Promise<DeviceSession> {
    const deviceId = await this.ensureDeviceId();
    const oauthRes = await this.oauth.signInWithGoogle();
    const payload = await this.transport.loginWithOAuth('google', oauthRes.idToken, deviceId, {
      email: oauthRes.email,
      name: oauthRes.fullName,
    });
    return this.persistSession(payload, deviceId);
  }

  async signInWithApple(): Promise<DeviceSession> {
    const deviceId = await this.ensureDeviceId();
    const oauthRes = await this.oauth.signInWithApple();
    const payload = await this.transport.loginWithOAuth('apple', oauthRes.idToken, deviceId, {
      email: oauthRes.email,
      name: oauthRes.fullName,
    });
    return this.persistSession(payload, deviceId);
  }

  async registerFleetAdmin(input: {
    name: string;
    organizationName: string;
    email: string;
    password: string;
    phone?: string;
  }): Promise<RegisterPendingResponse> {
    const deviceId = await this.ensureDeviceId();
    return this.transport.registerFleetAdmin({ ...input, deviceId });
  }

  async registerPersonalDriver(input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    vehicleId?: string;
  }): Promise<RegisterPendingResponse> {
    const deviceId = await this.ensureDeviceId();
    return this.transport.registerPersonalDriver({ ...input, deviceId });
  }

  async verifyEmail(email: string, code: string): Promise<DeviceSession> {
    const deviceId = await this.ensureDeviceId();
    const payload = await this.transport.verifyEmail(email, code, deviceId);
    return this.persistSession(payload, deviceId);
  }

  async resendOtp(email: string, purpose = 'signup_verify'): Promise<{ message: string; emailSent?: boolean }> {
    return this.transport.resendOtp(email, purpose);
  }

  async requestPasswordReset(email: string): Promise<{
    message: string;
    emailSent?: boolean;
    emailMode?: string;
    emailStatus?: string;
  }> {
    return this.transport.requestPasswordReset(email);
  }

  async completePasswordReset(email: string, code: string, newPassword: string): Promise<void> {
    await this.transport.completePasswordReset(email, code, newPassword);
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await this.authenticatedCall((token) =>
      this.transport.changePassword(token, currentPassword, newPassword),
    );
    if (this.session?.account.mustChangePassword) {
      await this.updateCachedAccount({ ...this.session.account, mustChangePassword: false });
    }
  }

  async requestEmailChange(newEmail: string): Promise<{
    message: string;
    pendingEmail?: string;
    emailSent?: boolean;
  }> {
    return this.authenticatedCall((token) => this.transport.requestEmailChange(token, newEmail));
  }

  async confirmEmailChange(code: string): Promise<Account> {
    const updated = await this.authenticatedCall((token) =>
      this.transport.confirmEmailChange(token, code),
    );
    await this.updateCachedAccount(updated);
    return updated;
  }

  async updateProfile(patch: { name?: string; phone?: string; vehicleId?: string }): Promise<Account> {
    const updated = await this.authenticatedCall((token) =>
      this.transport.updateAuthProfile(token, patch),
    );
    await this.updateCachedAccount(updated);
    return updated;
  }

  async updateCachedAccount(updated: Account): Promise<void> {
    if (!this.session) return;
    this.session = { ...this.session, account: updated };
    await this.platform.vaultSet(VAULT_ACCOUNT, JSON.stringify(updated));
    this.notify();
  }

  async signOut(): Promise<void> {
    const current = this.session;
    if (current) {
      await this.transport.logoutSession(current.refreshToken, current.accessToken).catch(() => {});
    }
    await this.clearVaultSession();
  }

  async deleteAccount(verification?: string): Promise<void> {
    await this.authenticatedCall((token) => this.transport.deleteAccount(token, verification));
    await Promise.all([
      this.platform.vaultDelete(VAULT_CONSENT),
      this.platform.vaultDelete(VAULT_ONBOARDING),
    ]);
    await this.clearVaultSession();
  }

  /**
   * Executes an authenticated call using a single-flight mutex on HTTP 401
   * so concurrent callers share one refresh token rotation.
   */
  async authenticatedCall<T>(fn: (accessToken: string) => Promise<T>): Promise<T> {
    const current = this.session;
    if (!current) {
      throw new TransportHttpError(401, 'Not authenticated.');
    }

    try {
      return await fn(current.accessToken);
    } catch (err) {
      if (!(err instanceof TransportHttpError) || err.status !== 401) {
        throw err;
      }

      const refreshed = await this.refreshWithMutex();
      if (!refreshed) {
        throw err;
      }
      return fn(refreshed.accessToken);
    }
  }

  private async refreshWithMutex(): Promise<DeviceSession | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    const current = this.session;
    if (!current?.refreshToken) {
      await this.clearVaultSession();
      return null;
    }

    this.refreshPromise = (async () => {
      try {
        const payload = await this.transport.refreshSession(current.refreshToken, current.deviceId);
        return await this.persistSession(payload, current.deviceId);
      } catch {
        await this.clearVaultSession();
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }
}
