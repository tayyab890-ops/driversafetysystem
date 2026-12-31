import test from 'node:test';
import assert from 'node:assert/strict';

import { AuthSession } from '../src/modules/authSession';
import { FleetOperations } from '../src/modules/fleetOperations';
import { InMemoryTransportAdapter } from '../src/seams/backendTransport';
import { FakePlatformAdapter } from '../src/seams/devicePlatform';
import { FakeOAuthAdapter } from '../src/seams/oauthIdentity';

test('FleetOperations manages DVR devices, connection lifecycle, status, and stream URLs', async () => {
  const transport = new InMemoryTransportAdapter();
  const platform = new FakePlatformAdapter();
  const oauth = new FakeOAuthAdapter();
  const auth = new AuthSession(transport, platform, oauth);
  const fleet = new FleetOperations(transport, auth, platform);

  await auth.signInWithPassword('admin@driveguard.ai', 'Password123!');

  const health = await fleet.getDvrHealth();
  assert.equal(health.ffmpegAvailable, true);

  const initialDevices = await fleet.listDvrDevices();
  assert.ok(initialDevices.length >= 2);

  const created = await fleet.createDvrDevice({
    name: 'Yard Gate NVR',
    host: '192.168.1.99',
    httpPort: 80,
    rtspPort: 554,
    username: 'admin',
    password: 'Secret123!',
    channels: 8,
    defaultStream: 'sub',
  });
  assert.equal(created.name, 'Yard Gate NVR');
  assert.equal(created.channels, 8);
  assert.equal(created.isConnected, false);

  const connected = await fleet.connectDvrDevice(created.id);
  assert.equal(connected.connected, true);
  assert.equal(connected.status, 'connected');

  const streamUrl = fleet.getDvrStreamUrl(created.id, 3, 'main');
  assert.ok(streamUrl && streamUrl.includes('channel=3') && streamUrl.includes('stream=main'));

  const status = await fleet.getDvrDeviceStatus(created.id);
  assert.equal(status.isConnected, true);

  const disconnected = await fleet.disconnectDvrDevice(created.id);
  assert.equal(disconnected.isConnected, false);
  assert.equal(disconnected.status, 'disconnected');

  await fleet.deleteDvrDevice(created.id);
  const afterDelete = await fleet.listDvrDevices();
  assert.equal(afterDelete.some((d) => d.id === created.id), false);
});
