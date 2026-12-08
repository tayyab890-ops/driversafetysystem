import test from 'node:test';
import assert from 'node:assert/strict';

import { AuthSession } from '../src/modules/authSession';
import { NodeSqliteDriver } from '../src/modules/nodeSqliteDriver';
import { SyncQueue } from '../src/modules/syncQueue';
import { InMemoryTransportAdapter } from '../src/seams/backendTransport';
import { FakePlatformAdapter } from '../src/seams/devicePlatform';
import { FakeOAuthAdapter } from '../src/seams/oauthIdentity';

test('SyncQueue supports starting, logging alerts, stopping warning/critical Trips offline, and idempotent flush on reconnect', async () => {
  const db = new NodeSqliteDriver(':memory:');
  const transport = new InMemoryTransportAdapter();
  const platform = new FakePlatformAdapter();
  const oauth = new FakeOAuthAdapter();
  const auth = new AuthSession(transport, platform, oauth);

  const session = await auth.signInWithPassword('driver@driveguard.ai', 'Password123!');

  // Drop network BEFORE starting Trip
  platform.online = false;
  const syncQueue = new SyncQueue(db, transport, auth, platform);

  const trip = await syncQueue.startTrip({ vehicle: 'TRK-OFFLINE-1' });
  assert.equal(trip.syncStatus, 'pending');
  assert.equal(trip.lifecycleState, 'active');

  await syncQueue.recordTelemetry(
    trip.clientUuid,
    {
      timestamp: new Date().toISOString(),
      safetyScore: 52,
      ear: 0.14,
      yaw: 4,
      pitch: -2,
      faceDetected: true,
      mileageDelta: 3.4,
    },
    'critical',
  );

  const alert = await syncQueue.recordAlert(trip.clientUuid, {
    category: 'drowsiness',
    title: 'Microsleep Warning',
    description: 'Eyes closed continuously for 1.9 seconds.',
    severity: 'critical',
    confidence: 0.97,
    metadata: { ear: 0.14, elapsedMs: 1900 },
  });

  // Stopping a Trip in 'critical' safetyState must succeed offline!
  const completedOffline = await syncQueue.endTrip(trip.clientUuid, 52);
  assert.equal(completedOffline.lifecycleState, 'completed');
  assert.equal(completedOffline.safetyState, 'critical');
  assert.equal(completedOffline.mileage, 3.4);
  assert.equal(completedOffline.alertCount, 1);
  assert.equal(completedOffline.criticalAlerts, 1);

  await syncQueue.acknowledgeAlert(alert.clientUuid);

  const beforeReconnect = await syncQueue.getSyncState();
  assert.equal(beforeReconnect.pendingTrips, 1);
  assert.equal(beforeReconnect.pendingAlerts, 1);
  assert.equal(beforeReconnect.pendingOutboxOps, 1);

  // Restore connectivity and flush twice — second flush must be an idempotent no-op
  platform.online = true;
  const firstFlush = await syncQueue.flushNow();
  assert.equal(firstFlush.syncedTrips, 1);
  assert.equal(firstFlush.syncedOps, 1);

  const secondFlush = await syncQueue.flushNow();
  assert.equal(secondFlush.syncedTrips, 0);
  assert.equal(secondFlush.syncedOps, 0);

  const remoteTrips = await transport.getDriverTrips(session.accessToken, 1, 20);
  const syncedRemote = remoteTrips.items.find((t) => t.clientUuid === trip.clientUuid);
  if (!syncedRemote) throw new Error('Expected syncedRemote');
  assert.equal(syncedRemote.mileage, 3.4);

  const afterSync = await syncQueue.getSyncState();
  assert.equal(afterSync.pendingTrips, 0);
  assert.equal(afterSync.pendingAlerts, 0);
  db.close();
});
