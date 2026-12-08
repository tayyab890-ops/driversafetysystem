import test from 'node:test';
import assert from 'node:assert/strict';

import { CURRENT_BIOMETRIC_POLICY_VERSION } from '../src/domain/defaults';
import { AuthSession } from '../src/modules/authSession';
import { PlanEntitlement } from '../src/modules/planEntitlement';
import { InMemoryTransportAdapter } from '../src/seams/backendTransport';
import { FakePlatformAdapter } from '../src/seams/devicePlatform';
import { FakeOAuthAdapter } from '../src/seams/oauthIdentity';

test('AuthSession uses a single-flight 401 refresh mutex, supports Google/Apple OAuth, Consent, and permanent Delete Account', async () => {
  const transport = new InMemoryTransportAdapter();
  const platform = new FakePlatformAdapter();
  const oauth = new FakeOAuthAdapter();
  const auth = new AuthSession(transport, platform, oauth);

  // Sign in with Apple creates driver account and stores credentials in secure vault
  const appleSession = await auth.signInWithApple();
  assert.equal(appleSession.account.role, 'driver');
  assert.ok(platform.vault.get('dg_access_token'));
  assert.ok(platform.vault.get('dg_refresh_token'));

  // Concurrent 401 calls must trigger ONLY ONE refresh rotation
  transport.expireAccessToken(appleSession.accessToken);
  const [me1, me2, me3] = await Promise.all([
    auth.authenticatedCall((tok) => transport.getMe(tok)),
    auth.authenticatedCall((tok) => transport.getMe(tok)),
    auth.authenticatedCall((tok) => transport.getMe(tok)),
  ]);
  assert.equal(me1.id, appleSession.account.id);
  assert.equal(me2.id, appleSession.account.id);
  assert.equal(me3.id, appleSession.account.id);
  assert.equal(transport.refreshCallCount, 1);

  // Consent recording & permanent deletion wipe all vault credentials
  await auth.recordConsent({
    policyVersion: CURRENT_BIOMETRIC_POLICY_VERSION,
    consentType: 'biometric_camera',
    acceptedAt: new Date().toISOString(),
    accepted: true,
  });
  assert.ok(await auth.getStoredConsent());

  await auth.deleteAccount();
  assert.equal(auth.getSession(), null);
  assert.equal(platform.vault.get('dg_access_token'), undefined);
  assert.equal(platform.vault.get('dg_refresh_token'), undefined);
  assert.equal(platform.vault.get('dg_biometric_consent'), undefined);
});

test('PlanEntitlement enforces read-only free quota without exposing payment actions', async () => {
  const transport = new InMemoryTransportAdapter();
  const platform = new FakePlatformAdapter();
  const oauth = new FakeOAuthAdapter();
  const auth = new AuthSession(transport, platform, oauth);
  const entitlement = new PlanEntitlement(transport, auth, platform);

  const session = await auth.signInWithPassword('driver@driveguard.ai', 'Password123!');
  let check = await entitlement.canStartTrip();
  assert.equal(check.allowed, true);

  // Exhaust free quota -> blocked cleanly with Web Portal message
  transport.setEntitlement(session.account.id, {
    tier: 'free',
    freeTripsUsed: 10,
    freeTripsLimit: 10,
    statusLabel: 'Free Tier (10 of 10 trips used)',
    syncedAt: new Date().toISOString(),
  });
  check = await entitlement.canStartTrip();
  assert.equal(check.allowed, false);
  assert.match(check.reason ?? '', /Web Portal/);

  // Externally activated Pro tier unlocks Trips immediately
  transport.setEntitlement(session.account.id, {
    tier: 'pro',
    freeTripsUsed: 10,
    freeTripsLimit: 10,
    statusLabel: 'Fleet Pro Active',
    syncedAt: new Date().toISOString(),
  });
  check = await entitlement.canStartTrip();
  assert.equal(check.allowed, true);
});
