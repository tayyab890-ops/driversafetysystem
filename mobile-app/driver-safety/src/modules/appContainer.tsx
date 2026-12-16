import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { DeviceSession } from '../domain/types';
import {
  FastApiTransportAdapter,
  InMemoryTransportAdapter,
  type BackendTransport,
} from '../seams/backendTransport';
import type { DevicePlatform } from '../seams/devicePlatform';
import { ExpoNativePlatformAdapter } from '../seams/expoPlatformAdapter';
import { GoogleAppleOAuthAdapter } from '../seams/expoOAuthAdapter';
import {
  OnDeviceMediaPipeAdapter,
  ServerWsFrameAdapter,
  type InferenceSource,
} from '../seams/inferenceSource';
import { AudioAlertEngine } from './audioAlertEngine';
import { AuthSession } from './authSession';
import { ExpoSqliteDriver } from './expoSqliteDriver';
import { FleetOperations } from './fleetOperations';
import { InferenceEngine, resolveConfiguredInferenceMode } from './inferenceEngine';
import { PlanEntitlement } from './planEntitlement';
import { SyncQueue } from './syncQueue';

export interface AppModules {
  transport: BackendTransport;
  platform: DevicePlatform;
  auth: AuthSession;
  syncQueue: SyncQueue;
  audio: AudioAlertEngine;
  inference: InferenceEngine;
  entitlement: PlanEntitlement;
  fleet: FleetOperations;
  session: DeviceSession | null;
  hydrated: boolean;
}

const AppModulesContext = createContext<AppModules | null>(null);

export function AppModulesProvider({ children }: { children: React.ReactNode }) {
  const container = useMemo(() => {
    const apiUrl = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';
    const backendMode = process.env.EXPO_PUBLIC_BACKEND_MODE || 'in_memory';
    const inferenceMode = resolveConfiguredInferenceMode(process.env.EXPO_PUBLIC_INFERENCE_MODE);

    const transport: BackendTransport =
      backendMode === 'fastapi'
        ? new FastApiTransportAdapter(apiUrl)
        : new InMemoryTransportAdapter();

    const platform = new ExpoNativePlatformAdapter();
    const oauth = new GoogleAppleOAuthAdapter();
    const auth = new AuthSession(transport, platform, oauth);
    const sqlite = new ExpoSqliteDriver();
    const syncQueue = new SyncQueue(sqlite, transport, auth, platform);
    const audio = new AudioAlertEngine(platform);

    const inferenceSource: InferenceSource =
      inferenceMode === 'server'
        ? new ServerWsFrameAdapter(async (providedSessionId?: string) => {
            const wsBase = apiUrl.replace(/^http/, 'ws');
            let sessionId = providedSessionId;
            if (!sessionId || sessionId.startsWith('LOCAL-')) {
              sessionId = await auth
                .authenticatedCall((tok) =>
                  transport.startRemoteSession
                    ? transport.startRemoteSession(tok, auth.getSession()?.account.vehicleId)
                    : Promise.resolve({ sessionId: 'active' }),
                )
                .then((r) => r.sessionId);
            }
            const resolvedSessionId = sessionId || 'active';
            const tok = auth.getSession()?.accessToken ?? '';
            if (!tok) {
              throw new Error('Authentication session expired. Please sign in again.');
            }
            return `${wsBase}/ws/monitor/${encodeURIComponent(resolvedSessionId)}?token=${encodeURIComponent(tok)}`;
          })
        : new OnDeviceMediaPipeAdapter();

    const inference = new InferenceEngine(inferenceSource, platform);
    const entitlement = new PlanEntitlement(transport, auth, platform);
    const fleet = new FleetOperations(transport, auth, platform);

    return {
      transport,
      platform,
      auth,
      syncQueue,
      audio,
      inference,
      entitlement,
      fleet,
    };
  }, []);

  const [session, setSession] = useState<DeviceSession | null>(() => container.auth.getSession());
  const [hydrated, setHydrated] = useState<boolean>(() => container.auth.isHydrated());

  useEffect(() => {
    const unsub = container.auth.subscribe((next) => {
      setSession(next);
      setHydrated(container.auth.isHydrated());
    });
    void container.auth.hydrate().then((restored) => {
      setSession(restored);
      setHydrated(true);
    });
    return unsub;
  }, [container]);

  const value: AppModules = useMemo(
    () => ({
      ...container,
      session,
      hydrated,
    }),
    [container, session, hydrated],
  );

  return <AppModulesContext.Provider value={value}>{children}</AppModulesContext.Provider>;
}

export function useAppModules(): AppModules {
  const ctx = useContext(AppModulesContext);
  if (!ctx) throw new Error('useAppModules must be used inside AppModulesProvider');
  return ctx;
}
