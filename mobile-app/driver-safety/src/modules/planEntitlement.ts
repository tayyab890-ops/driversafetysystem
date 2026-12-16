import type { PlanEntitlement as PlanEntitlementModel } from '../domain/types';
import type { BackendTransport } from '../seams/backendTransport';
import type { DevicePlatform } from '../seams/devicePlatform';
import type { AuthSession } from './authSession';

const VAULT_ENTITLEMENT_CACHE = 'dg_plan_entitlement_cache';

export interface StartTripEligibility {
  allowed: boolean;
  reason?: string;
  entitlement: PlanEntitlementModel;
}

/**
 * Read-only Plan Entitlement module.
 * Enforces Apple Guideline 3.1.1 & Google Play compliance by exposing only quota/tier state
 * with zero payment links, Invoices, or Payment Proof upload controls on mobile.
 */
export class PlanEntitlement {
  private cached: PlanEntitlementModel | null = null;

  private readonly transport: BackendTransport;
  private readonly auth: AuthSession;
  private readonly platform: DevicePlatform;

  constructor(
    transport: BackendTransport,
    auth: AuthSession,
    platform: DevicePlatform,
  ) {
    this.transport = transport;
    this.auth = auth;
    this.platform = platform;
  }

  async getEntitlement(): Promise<PlanEntitlementModel> {
    if (await this.platform.isOnline()) {
      try {
        const fresh = await this.auth.authenticatedCall((token) =>
          this.transport.getPlanEntitlement(token),
        );
        this.cached = fresh;
        await this.platform.vaultSet(VAULT_ENTITLEMENT_CACHE, JSON.stringify(fresh));
        return fresh;
      } catch {
        // Fallback to cached entitlement if offline or transient error
      }
    }

    if (this.cached) return this.cached;

    const raw = await this.platform.vaultGet(VAULT_ENTITLEMENT_CACHE);
    if (raw) {
      try {
        this.cached = JSON.parse(raw) as PlanEntitlementModel;
        return this.cached;
      } catch {
        // Ignore malformed cache
      }
    }

    return {
      tier: 'free',
      accountMode: 'personal',
      orgType: 'personal',
      freeTripsUsed: 0,
      freeTripsLimit: 10,
      statusLabel: 'Free Tier (Offline)',
      syncedAt: new Date().toISOString(),
    };
  }

  async refresh(): Promise<PlanEntitlementModel> {
    return this.getEntitlement();
  }

  async canStartTrip(): Promise<StartTripEligibility> {
    const entitlement = await this.getEntitlement();
    if (entitlement.tier === 'pro') {
      return { allowed: true, entitlement };
    }
    // Fleet seats are not trip quotas; freeTripsLimit 0 means unlimited / N/A
    if (entitlement.accountMode === 'fleet' || entitlement.orgType === 'fleet' || entitlement.freeTripsLimit <= 0) {
      return { allowed: true, entitlement };
    }
    if (entitlement.freeTripsUsed >= entitlement.freeTripsLimit) {
      return {
        allowed: false,
        reason:
          'Personal free trip allowance reached (10 trips). Unlock Personal Pro on the DriveGuard Web Portal.',
        entitlement,
      };
    }
    return { allowed: true, entitlement };
  }
}
