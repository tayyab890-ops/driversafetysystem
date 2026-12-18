---
status: accepted
---

# Dual Env-Switchable Inference Engine with Millisecond Thresholds

We default mobile monitoring to on-device face-landmark inference (`on_device`) while retaining an environment-switchable server frame-streaming mode (`server`) behind the `InferenceSource` seam, and evaluate all drowsiness, microsleep, and distraction durations in elapsed milliseconds rather than raw frame counts.

## Considered Options

- **Server-only 14 FPS JPEG streaming**: Rejected as the default because continuous camera uploads consume ~1.2–3.2 GB/hour on cellular plans, overheat windshield-mounted phones, fail in tunnels and cellular dead zones, and saturate backend workers.
- **On-device-only inference**: Rejected because the team needs a zero-code environment switch to fall back to the existing server vision pipeline for QA comparisons and parity testing.

## Consequences

- Store production builds ship with `on_device` as the default so raw camera frames never leave the device, cellular bandwidth stays under ~7 MB/hour, and local protection works offline.
- Switching to `server` mode throttles uploads (3–5 FPS, low resolution) and surfaces explicit warnings on cellular usage or connection loss.
- Moving from frame counts to elapsed milliseconds prevents FPS drops or thermal throttling from silently delaying drowsiness and microsleep alerts, and requires Phase 2 backend endpoints to accept lightweight JSON telemetry and batch alerts.
