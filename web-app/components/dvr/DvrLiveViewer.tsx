'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  Square,
} from 'lucide-react';
import { dvrApi, DvrDevice, DvrStreamType } from '@/lib/dvrApi';

interface DvrLiveViewerProps {
  device: DvrDevice | null;
  ffmpegAvailable: boolean;
  onStatusChange?: () => void;
}

export function DvrLiveViewer({
  device,
  ffmpegAvailable,
  onStatusChange,
}: DvrLiveViewerProps) {
  const [selectedChannel, setSelectedChannel] = useState<number>(1);
  const [selectedStream, setSelectedStream] = useState<DvrStreamType>('sub');
  const [isStreamingRequested, setIsStreamingRequested] = useState(false);
  const [viewerState, setViewerState] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [streamError, setStreamError] = useState<string>('');
  const [streamNonce, setStreamNonce] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const previousDeviceIdRef = useRef<string | null>(null);

  useEffect(() => {
    const prevId = previousDeviceIdRef.current;
    if (prevId && prevId !== device?.id) {
      dvrApi.stopStream(prevId).catch(() => {});
    }
    previousDeviceIdRef.current = device?.id || null;

    setSelectedChannel(1);
    setSelectedStream(device?.default_stream || 'sub');
    setIsStreamingRequested(false);
    setViewerState('idle');
    setStreamError('');
  }, [device?.id, device?.default_stream]);

  useEffect(() => {
    return () => {
      if (previousDeviceIdRef.current) {
        dvrApi.stopStream(previousDeviceIdRef.current).catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!device || !isStreamingRequested || viewerState === 'error') return;

    const timer = setInterval(async () => {
      try {
        const status = await dvrApi.getDeviceStatus(device.id);
        if (status.status === 'error' && status.error) {
          setViewerState('error');
          setStreamError(status.error);
          setIsStreamingRequested(false);
          onStatusChange?.();
        } else if (status.status === 'streaming') {
          setViewerState('live');
        }
      } catch {
        // Ignore transient status poll errors
      }
    }, 2500);

    return () => clearInterval(timer);
  }, [device, isStreamingRequested, viewerState, onStatusChange]);

  const handleStartStream = useCallback(() => {
    if (!device) return;
    if (!ffmpegAvailable) {
      setViewerState('error');
      setStreamError(
        'FFmpeg was not found on the backend. Install FFmpeg / ffmpeg-static or set FFMPEG_PATH to view live streams.',
      );
      return;
    }
    setStreamError('');
    setViewerState('connecting');
    setStreamNonce(Date.now());
    setIsStreamingRequested(true);
  }, [device, ffmpegAvailable]);

  const handleStopStream = useCallback(async () => {
    if (!device) return;
    setIsStreamingRequested(false);
    setViewerState('idle');
    setStreamError('');
    try {
      await dvrApi.stopStream(device.id);
      onStatusChange?.();
    } catch {
      // Viewer is already stopped locally
    }
  }, [device, onStatusChange]);

  const handleChannelChange = useCallback(
    (ch: number) => {
      setSelectedChannel(ch);
      setStreamError('');
      if (isStreamingRequested && device) {
        setViewerState('connecting');
        setStreamNonce(Date.now());
      }
    },
    [isStreamingRequested, device],
  );

  const handleStreamTypeChange = useCallback(
    (type: DvrStreamType) => {
      setSelectedStream(type);
      setStreamError('');
      if (isStreamingRequested && device) {
        setViewerState('connecting');
        setStreamNonce(Date.now());
      }
    },
    [isStreamingRequested, device],
  );

  const handleImageLoad = useCallback(() => {
    setViewerState('live');
    setStreamError('');
    onStatusChange?.();
  }, [onStatusChange]);

  const handleImageError = useCallback(async () => {
    if (!device) return;
    setIsStreamingRequested(false);
    setViewerState('error');
    try {
      const status = await dvrApi.getDeviceStatus(device.id);
      setStreamError(
        status.error ||
          'Unable to load live video stream. Check DVR credentials, network reachability, channel number, and FFmpeg setup.',
      );
    } catch (err: unknown) {
      setStreamError(
        err instanceof Error ? err.message : 'Unable to load live video stream from the DVR.',
      );
    }
    onStatusChange?.();
  }, [device, onStatusChange]);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Browser policy may block fullscreen
    }
  }, []);

  if (!device) {
    return (
      <div
        className="sa-card"
        style={{
          minHeight: 380,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: '0.5rem',
        }}
      >
        <Camera size={24} style={{ opacity: 0.55 }} aria-hidden />
        <strong style={{ fontSize: '0.98rem' }}>Select a DVR Device</strong>
        <p className="sa-muted" style={{ margin: 0, maxWidth: 380, fontSize: '0.82rem' }}>
          Choose a configured Hikvision DVR from the list—or add a new device—to select cameras and view live footage.
        </p>
      </div>
    );
  }

  const streamUrl = isStreamingRequested
    ? dvrApi.getStreamUrl(device.id, selectedChannel, selectedStream, streamNonce)
    : null;

  const channelNumbers = Array.from({ length: device.channels }, (_, i) => i + 1);

  const badge =
    viewerState === 'live'
      ? { cls: 'sa-badge sa-badge-ok', label: 'Live' }
      : viewerState === 'connecting'
        ? { cls: 'sa-badge sa-badge-warn', label: 'Connecting' }
        : viewerState === 'error'
          ? { cls: 'sa-badge sa-badge-danger', label: 'Error' }
          : { cls: 'sa-badge sa-badge-info', label: 'Idle' };

  return (
    <div className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
      {/* Viewer Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          paddingBottom: '0.7rem',
          borderBottom: '1px solid var(--sa-border)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: '1rem', color: 'var(--sa-white)' }}>{device.name}</strong>
            <span className={badge.cls}>{badge.label}</span>
          </div>
          <div className="sa-mono sa-muted" style={{ fontSize: '0.74rem', marginTop: 3 }}>
            {device.host}:{device.rtsp_port} &bull; Camera CH {selectedChannel} &bull;{' '}
            {selectedStream === 'main' ? 'Main Stream (HD)' : 'Substream (Fast)'}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
          {!isStreamingRequested ? (
            <button
              type="button"
              className="sa-btn sa-btn-primary"
              onClick={handleStartStream}
            >
              <Play size={14} aria-hidden />
              <span>Start Stream</span>
            </button>
          ) : (
            <>
              <button type="button" className="sa-btn" onClick={handleStartStream}>
                <RefreshCw size={13} aria-hidden />
                <span>Reconnect</span>
              </button>
              <button
                type="button"
                className="sa-btn sa-btn-danger"
                onClick={() => void handleStopStream()}
              >
                <Square size={13} aria-hidden />
                <span>Stop Stream</span>
              </button>
            </>
          )}

          <button type="button" className="sa-btn sa-btn-ghost" onClick={() => void toggleFullscreen()}>
            {isFullscreen ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {streamError ? (
        <div className="sa-error" role="alert">
          {streamError}
        </div>
      ) : null}

      {/* Video Stage */}
      <div
        ref={containerRef}
        style={{
          position: 'relative',
          width: isFullscreen ? '100vw' : '100%',
          height: isFullscreen ? '100vh' : undefined,
          aspectRatio: isFullscreen ? undefined : '16 / 9',
          minHeight: isFullscreen ? undefined : 300,
          background: '#000',
          border: isFullscreen ? 'none' : '1px solid var(--sa-border)',
          borderRadius: isFullscreen ? 0 : 'var(--sa-radius)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        }}
      >
        {streamUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={streamNonce}
            src={streamUrl}
            alt={`${device.name} - Camera ${selectedChannel}`}
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            onLoad={handleImageLoad}
            onError={() => void handleImageError()}
          />
        ) : (
          <div style={{ textAlign: 'center', padding: '1.5rem' }}>
            <Camera size={26} style={{ margin: '0 auto 0.5rem', opacity: 0.5 }} aria-hidden />
            <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
              Camera CH {selectedChannel} Ready
            </div>
            <div className="sa-mono sa-muted" style={{ fontSize: '0.75rem', marginTop: 4 }}>
              Click &ldquo;Start Stream&rdquo; to view live footage via RTSP &amp; FFmpeg.
            </div>
          </div>
        )}

        {isStreamingRequested && viewerState === 'connecting' ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.72)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
            }}
          >
            <Loader2 size={22} className="animate-spin" aria-hidden />
            <span className="sa-mono" style={{ fontSize: '0.76rem' }}>
              Connecting to CH {selectedChannel} ({selectedStream === 'main' ? 'Main' : 'Substream'})…
            </span>
          </div>
        ) : null}

        {isFullscreen ? (
          <div style={{ position: 'absolute', top: 16, right: 16, display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className={badge.cls}>
              {device.name} &bull; CH {selectedChannel} &bull; {badge.label}
            </span>
            <button type="button" className="sa-btn" onClick={() => void toggleFullscreen()}>
              <Minimize2 size={14} aria-hidden />
              <span>Exit</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Camera & Stream Selectors */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div style={{ flex: 1, minWidth: 220 }}>
          <div className="sa-label" style={{ marginBottom: 6 }}>
            Camera channels ({device.channels})
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {channelNumbers.map((ch) => (
              <button
                key={ch}
                type="button"
                className={`sa-btn${ch === selectedChannel ? ' sa-btn-primary' : ' sa-btn-ghost'}`}
                onClick={() => handleChannelChange(ch)}
                style={{ padding: '0.38rem 0.65rem', fontSize: '0.76rem' }}
              >
                CH {ch}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="sa-label" style={{ marginBottom: 6 }}>
            Stream quality
          </div>
          <div style={{ display: 'flex', gap: '0.35rem' }}>
            <button
              type="button"
              className={`sa-btn${selectedStream === 'sub' ? ' sa-btn-primary' : ' sa-btn-ghost'}`}
              onClick={() => handleStreamTypeChange('sub')}
              style={{ padding: '0.38rem 0.7rem', fontSize: '0.76rem' }}
            >
              Substream
            </button>
            <button
              type="button"
              className={`sa-btn${selectedStream === 'main' ? ' sa-btn-primary' : ' sa-btn-ghost'}`}
              onClick={() => handleStreamTypeChange('main')}
              style={{ padding: '0.38rem 0.7rem', fontSize: '0.76rem' }}
            >
              Main Stream
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
