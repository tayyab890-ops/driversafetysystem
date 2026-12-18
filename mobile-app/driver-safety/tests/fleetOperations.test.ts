import test from 'node:test';
import assert from 'node:assert/strict';

import { AuthSession } from '../src/modules/authSession';
import { FleetOperations } from '../src/modules/fleetOperations';
import { InMemoryTransportAdapter } from '../src/seams/backendTransport';
import { FakePlatformAdapter } from '../src/seams/devicePlatform';
import { FakeOAuthAdapter } from '../src/seams/oauthIdentity';

test('FleetOperations separates Mark Safe vs Escalate, stops warning Trips, enrolls Drivers with temp password, and calls Drivers', async () => {
  const transport = new InMemoryTransportAdapter();
  const platform = new FakePlatformAdapter();
  const oauth = new FakeOAuthAdapter();
  const auth = new AuthSession(transport, platform, oauth);
  const fleet = new FleetOperations(transport, auth, platform);

  await auth.signInWithPassword('admin@driveguard.ai', 'Password123!');

  // Stopping a stuck Trip in 'warning' safetyState succeeds
  const dash = await fleet.getDashboard();
  assert.ok(dash.activeTrips.length >= 1);
  const warningTrip = dash.activeTrips.find((t) => t.safetyState === 'warning');
  if (!warningTrip) throw new Error('Expected seeded warningTrip');
  const tripDetail = await fleet.getTripDetail(warningTrip.id);
  assert.equal(tripDetail.id, warningTrip.id);
  const stopped = await fleet.stopTrip(warningTrip.id);
  assert.equal(stopped.lifecycleState, 'completed');

  // Escalate must set adminTriageStatus = 'escalated' with note (NOT 'cleared'!)
  const alertDetail = await fleet.getAlertDetail('ALT-502');
  assert.equal(alertDetail.id, 'ALT-502');
  const escalated = await fleet.triageAlert('ALT-502', 'escalated', 'Dispatched call to driver');
  assert.equal(escalated.adminTriageStatus, 'escalated');
  assert.equal(escalated.triageNote, 'Dispatched call to driver');

  // Enroll Driver persists phone, generates temp password, enables one-tap calling & status toggle
  const enrolled = await fleet.enrollDriver({
    name: 'Jordan Vance',
    email: 'jordan.vance@driveguard.ai',
    phone: '+1-555-0177',
    vehicle: 'TRK-770',
  });
  assert.equal(enrolled.driver.phone, '+1-555-0177');
  assert.ok(enrolled.temporaryPassword && enrolled.temporaryPassword.length >= 8);

  const detail = await fleet.getDriverDetail(enrolled.driver.id);
  assert.equal(detail.phone, '+1-555-0177');
  await fleet.callDriver(detail.phone!);
  assert.deepEqual(platform.dialedNumbers, ['+1-555-0177']);

  const toggled = await fleet.toggleDriverStatus(enrolled.driver.id);
  assert.equal(toggled.isActive, false);
});
