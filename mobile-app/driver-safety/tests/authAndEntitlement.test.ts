import test from 'node:test';
import assert from 'node:assert/strict';

import { CURRENT_BIOMETRIC_POLICY_VERSION } from '../src/domain/defaults';
import { AuthSession } from '../src/modules/authSession';
import { PlanEntitlement } from '../src/modules/planEntitlement';
import { InMemoryTransportAdapter, TransportHttpError } from '../src/seams/backendTransport';
import { FakePlatformAdapter } from '../src/seams/devicePlatform';
import { FakeOAuthAdapter } from '../src/seams/oauthIdentity';

test('AuthSession registers Fleet Manager organizations, uses single-flight 401 refresh mutex, Consent, and Delete Account', async () => {
  const transport = new InMemoryTransportAdapter();
  const platform = new FakePlatformAdapter();
  const oauth = new FakeOAuthAdapter();
  const auth = new AuthSession(transport, platform, oauth);

  // Register Fleet Manager — email OTP required before session tokens
  const pending = await auth.registerFleetAdmin({
    organizationName: 'NorthStar Freight',
    name: 'Elena Rostova',
    email: 'elena@northstar.io',
    password: 'StrongPassword#2026',
    phone: '+1-555-0111',
  });
  assert.equal(pending.requiresEmailVerification, true);
  assert.equal(pending.email, 'elena@northstar.io');
  const adminSession = await auth.verifyEmail('elena@northstar.io', '482910');
  assert.equal(adminSession.account.role, 'admin');
  assert.equal(adminSession.account.organizationName, 'NorthStar Freight');
  assert.equal(adminSession.account.orgType, 'fleet');
  assert.equal(adminSession.account.isOrgOwner, true);
  assert.equal(adminSession.account.planTier, 'free');
  assert.equal(adminSession.account.maxDrivers, 3);
  assert.ok(adminSession.account.organizationId);
  assert.ok(platform.vault.get('dg_access_token'));
  assert.ok(platform.vault.get('dg_refresh_token'));

  // Concurrent 401 calls must trigger ONLY ONE refresh rotation
  transport.expireAccessToken(adminSession.accessToken);
  const [me1, me2, me3] = await Promise.all([
    auth.authenticatedCall((tok) => transport.getMe(tok)),
    auth.authenticatedCall((tok) => transport.getMe(tok)),
    auth.authenticatedCall((tok) => transport.getMe(tok)),
  ]);
  assert.equal(me1.id, adminSession.account.id);
  assert.equal(me2.id, adminSession.account.id);
  assert.equal(me3.id, adminSession.account.id);
  assert.equal(transport.refreshCallCount, 1);

  // Consent recording & permanent deletion wipe all vault credentials
  await auth.recordConsent({
    policyVersion: CURRENT_BIOMETRIC_POLICY_VERSION,
    consentType: 'biometric_camera',
    acceptedAt: new Date().toISOString(),
    accepted: true,
  });
  assert.ok(await auth.getStoredConsent());

  await auth.deleteAccount('StrongPassword#2026');
  assert.equal(auth.getSession(), null);
  assert.equal(platform.vault.get('dg_access_token'), undefined);
  assert.equal(platform.vault.get('dg_refresh_token'), undefined);
  assert.equal(platform.vault.get('dg_biometric_consent'), undefined);
});

test('AuthSession registers Personal Driver with trip-quota entitlement and driver-only role', async () => {
  const transport = new InMemoryTransportAdapter();
  const platform = new FakePlatformAdapter();
  const oauth = new FakeOAuthAdapter();
  const auth = new AuthSession(transport, platform, oauth);
  const entitlement = new PlanEntitlement(transport, auth, platform);

  const pending = await auth.registerPersonalDriver({
    name: 'Jordan Solo',
    email: 'jordan.solo@driveguard.ai',
    password: 'StrongPassword#2026',
    vehicleId: 'CAR-1',
  });
  assert.equal(pending.requiresEmailVerification, true);
  const personal = await auth.verifyEmail('jordan.solo@driveguard.ai', '482910');
  assert.equal(personal.account.role, 'driver');
  assert.equal(personal.account.orgType, 'personal');
  assert.equal(personal.account.isOrgOwner, true);
  assert.equal(personal.account.planTier, 'free');
  assert.equal(personal.account.maxDrivers, 1);

  const plan = await entitlement.getEntitlement();
  assert.equal(plan.accountMode, 'personal');
  assert.equal(plan.freeTripsLimit, 10);
  assert.equal(plan.tier, 'free');

  let check = await entitlement.canStartTrip();
  assert.equal(check.allowed, true);

  transport.setEntitlement(personal.account.id, {
    ...plan,
    freeTripsUsed: 10,
    freeTripsLimit: 10,
    statusLabel: 'Personal Free (10 of 10 trips used)',
  });
  check = await entitlement.canStartTrip();
  assert.equal(check.allowed, false);
  assert.match(check.reason ?? '', /Personal free trip/);
});

test('Fleet free seat limit blocks fourth enroll; PlanEntitlement ignores trip quotas for fleet', async () => {
  const transport = new InMemoryTransportAdapter();
  const platform = new FakePlatformAdapter();
  const oauth = new FakeOAuthAdapter();
  const auth = new AuthSession(transport, platform, oauth);
  const entitlement = new PlanEntitlement(transport, auth, platform);

  await auth.registerFleetAdmin({
    organizationName: 'Seat Cap Fleet',
    name: 'Cap Admin',
    email: 'cap.admin@driveguard.ai',
    password: 'StrongPassword#2026',
  });
  const admin = await auth.verifyEmail('cap.admin@driveguard.ai', '482910');

  for (let i = 0; i < 3; i += 1) {
    const enrolled = await transport.enrollDriver(admin.accessToken, {
      name: `Seat Driver ${i}`,
      email: `seat${i}@driveguard.ai`,
      sendEmail: false,
    });
    assert.ok(enrolled.driver.id);
  }

  await assert.rejects(
    () =>
      transport.enrollDriver(admin.accessToken, {
        name: 'Over Cap',
        email: 'overcap@driveguard.ai',
        sendEmail: false,
      }),
    (err: unknown) => err instanceof TransportHttpError && err.status === 402,
  );

  const fleetPlan = await entitlement.getEntitlement();
  assert.equal(fleetPlan.accountMode, 'fleet');
  assert.equal(fleetPlan.maxDrivers, 3);
  assert.equal(fleetPlan.driversUsed, 3);

  // Fleet mode must not block trips via freeTripsLimit=0
  const tripCheck = await entitlement.canStartTrip();
  assert.equal(tripCheck.allowed, true);
});

test('PlanEntitlement enforces read-only free quota without exposing payment actions', async () => {
  const transport = new InMemoryTransportAdapter();
  const platform = new FakePlatformAdapter();
  const oauth = new FakeOAuthAdapter();
  const auth = new AuthSession(transport, platform, oauth);
  const entitlement = new PlanEntitlement(transport, auth, platform);

  // Use personal-style entitlement override on seeded driver for trip quota messaging
  const session = await auth.signInWithPassword('driver@driveguard.ai', 'Password123!');
  transport.setEntitlement(session.account.id, {
    tier: 'free',
    accountMode: 'personal',
    orgType: 'personal',
    freeTripsUsed: 2,
    freeTripsLimit: 10,
    statusLabel: 'Personal Free (2 of 10 trips used)',
    syncedAt: new Date().toISOString(),
  });
  let check = await entitlement.canStartTrip();
  assert.equal(check.allowed, true);

  transport.setEntitlement(session.account.id, {
    tier: 'free',
    accountMode: 'personal',
    orgType: 'personal',
    freeTripsUsed: 10,
    freeTripsLimit: 10,
    statusLabel: 'Personal Free (10 of 10 trips used)',
    syncedAt: new Date().toISOString(),
  });
  check = await entitlement.canStartTrip();
  assert.equal(check.allowed, false);
  assert.match(check.reason ?? '', /Web Portal|Personal/);

  transport.setEntitlement(session.account.id, {
    tier: 'pro',
    accountMode: 'personal',
    orgType: 'personal',
    freeTripsUsed: 10,
    freeTripsLimit: 0,
    statusLabel: 'Personal Pro (unlimited trips)',
    syncedAt: new Date().toISOString(),
  });
  check = await entitlement.canStartTrip();
  assert.equal(check.allowed, true);
});
