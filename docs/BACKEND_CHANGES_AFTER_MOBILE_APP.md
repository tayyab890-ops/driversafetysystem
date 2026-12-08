# DriveGuard AI — Backend Changes Required After Mobile App Build

**Document Version:** v1.0 (Post-Mobile App Baseline)  
**Date:** December 8, 2026  
**Status:** Phase 2 Implemented & Connected (CHG-001 Complete)  
**Related Docs:** `docs/MOBILE_SRS.md`, `docs/MOBILE_PRD.md`, `CONTEXT.md`, `docs/adr/0001-dual-inference-engine.md`, `docs/adr/0002-offline-first-sync-queue.md`, `docs/adr/0003-web-only-invoice-provisioning.md`

---

## Purpose & Living Change Policy

Per [ADR-0002](adr/0002-offline-first-sync-queue.md), the mobile application (`mobile-app/driver-safety`) was built first against clean seams (`BackendTransport`, `InferenceSource`, `DevicePlatform`, `OAuthIdentity`) and currently defaults to:
- `EXPO_PUBLIC_BACKEND_MODE=in_memory`
- `EXPO_PUBLIC_INFERENCE_MODE=on_device`

This document is the **living engineering specification** for every backend fix, database migration, REST/WebSocket endpoint, hybrid inference contract, and Web-Portal-only billing workflow required before switching the mobile app to `EXPO_PUBLIC_BACKEND_MODE=fastapi` (and optionally `EXPO_PUBLIC_INFERENCE_MODE=server`) in production. Future backend changes should be appended to **Section 5 (Change Log & Future Amendments)**.

---

## 1. P0 / P1 Bug Fixes in Existing Backend (`backend/app/`)

| Priority | Backend File & Line | Defect Identified in Audit | Required Fix |
|---|---|---|---|
| **P0** | `backend/app/api/routes/sessions.py:29-42, 89-90` | `POST /api/sessions/{id}/stop` rejects with HTTP `400` unless `status == "active"`, yet live monitoring changes `status` to `"warning"` or `"critical"`. `/start` also ignores `warning`/`critical` sessions, creating duplicates. | Decouple `lifecycle_state` (`active \| paused \| completed`) from `safety_state` (`normal \| caution \| warning \| critical`). Allow `/stop` on any non-completed Trip (`active`, `paused`, `warning`, `critical`), and deduplicate `/start` across all non-completed states. |
| **P0** | `backend/app/api/routes/auth.py:101, 136-187, 217` | (1) `LoginRequest.role` defaults to `"driver"`, blocking unified mobile login for Admins; (2) login revokes *all* prior refresh tokens, kicking users off web when signing into mobile; (3) `register` skips `.lower().strip()`; (4) SQLite naive vs. aware datetime comparison at `auth.py:217` can raise `TypeError`. | Make `LoginRequest.role` optional (`None` = accept account's true role); track `refresh_tokens` per `(user_id, device_id, platform)` so mobile + web stay signed in concurrently; normalize email `.lower().strip()` on register & login; normalize UTC timestamps before comparison. |
| **P0** | `backend/app/core/config.py:20,61` & `security.py:38,129` | Hardcoded fallback `JWT_SECRET` in `config.py`; missing `exp` check passes in `security.py:129`; PBKDF2 runs at 100k iterations (`passlib`/`bcrypt` absent from `requirements.txt`). | Require `JWT_SECRET` from environment in non-dev mode; reject any JWT missing `exp`; upgrade password hashing to `argon2`/`bcrypt` (or ≥ 600k PBKDF2 iterations). |
| **P0** | `backend/app/websocket/monitoring.py:46,58,483-508` | `websocket.accept()` runs before auth; missing `token` bypasses auth completely on `/ws/monitor/{id}`; invalid tokens leak references in `ws_manager.monitor_connections`; `/ws/dashboard/driver/{id}` and `/ws/dashboard/admin` have **zero auth**. | Validate JWT and role/session ownership **before** `websocket.accept()` (or via immediate auth frame with short timeout) across all 3 WebSocket routes; clean up `ConnectionManager` in `finally`. |
| **P0** | `backend/app/websocket/monitoring.py:119,244-274` & `ai/face_detection/processor.py:304-327` & `ai/drowsiness/detector.py:124` | (1) MediaPipe/OpenCV runs synchronously on asyncio loop (~2–4 drivers max/worker); (2) `_simulated_result()` silently returns fake healthy `face_detected: True` on failures; (3) Microsleep escalation (`>=25` frames) never persists `critical` alert because `new_alert_fired` was set at frame 15; (4) `if drowsy elif distracted elif weapon` drops concurrent alerts; (5) thresholds are frame-counted instead of elapsed ms. | Offload CV inference via `asyncio.to_thread`; remove `_simulated_result()` fake healthy output and emit `{ type: "error", message }`; fire independent `critical` microsleep alert; evaluate hazards in **elapsed milliseconds** (`drowsy_ms`, `microsleep_ms`, `distraction_ms`, `face_absent_ms`) matching mobile `InferenceEngine`; gate `simulate_scenario` behind dev-only config; defer weapon detection to Phase 2. |
| **P1** | `backend/app/api/routes/admin.py:224,272,342` & `driver.py:229,453` | `phone` on `AdminCreateDriverRequest` is echoed back but never persisted; `admin/drivers/{id}` sessions lack `.order_by(desc(start_time))`; N+1 queries on dashboards and unbounded `TelemetryRecord` load in `/driver/reports`. | Persist `phone` on `users`; order recent Trips descending; replace N+1 loops and in-memory telemetry scans with SQL aggregations. |

---

## 2. Database Schema & Alembic Migration Plan

### 2.1 Modifications to Existing Tables
- **`users`**:
  - Add `phone VARCHAR(32) NULL`
  - Add `oauth_provider VARCHAR(20) NULL` (`google | apple`) and `oauth_sub VARCHAR(255) NULL` (indexed composite `(oauth_provider, oauth_sub)`)
- **`refresh_tokens`**:
  - Add `device_id VARCHAR(128) NOT NULL` (indexed)
  - Add `platform VARCHAR(20) NOT NULL DEFAULT 'web'` (`ios | android | web`)
- **`driving_sessions`**:
  - Add `client_uuid VARCHAR(128) NULL UNIQUE` (indexed, for idempotent offline batch sync)
  - Add `lifecycle_state VARCHAR(20) NOT NULL DEFAULT 'active'` (`active | paused | completed`)
  - Add `safety_state VARCHAR(20) NOT NULL DEFAULT 'normal'` (`normal | caution | warning | critical`)
  - Ensure `miles_monitored FLOAT NOT NULL DEFAULT 0.0` updates from opt-in GPS deltas
- **`safety_alerts`**:
  - Add `client_uuid VARCHAR(128) NULL UNIQUE` (indexed, for idempotent offline batch sync)
  - Add `driver_acknowledged_at TIMESTAMPTZ NULL` (separate from Admin triage)
  - Add `admin_triage_status VARCHAR(20) NOT NULL DEFAULT 'pending'` (`pending | cleared | escalated`)
  - Add `triage_note TEXT NULL`

### 2.2 New Tables
1. **`consent_records`**: `id`, `user_id` (FK CASCADE), `policy_version`, `consent_type` (`biometric_camera | terms_privacy | gps_mileage`), `accepted` (bool), `accepted_at`.
2. **`driver_preferences`**: `user_id` (PK, FK CASCADE), `preset` (`strict | balanced | relaxed | custom`), `thresholds_json` (`drowsyMs`, `microsleepMs`, `distractionMs`, `faceAbsentMs`, `earThreshold`, `yawDegrees`, `pitchDownDegrees`), `voice_prompts_enabled`, `chime_volume`, `haptics_enabled`, `auto_night_mode`, `opt_in_mileage`, `updated_at`.
3. **`device_push_tokens`**: `id`, `user_id` (FK CASCADE), `token` (unique), `platform` (`ios | android`), `created_at`, `updated_at`.
4. **`password_reset_codes`**: `id`, `email` (indexed), `code_hash`, `expires_at`, `used_at`.
5. **`plan_entitlements`**: `user_id` (PK, FK CASCADE), `tier` (`free | pro`), `free_trips_used`, `free_trips_limit` (default `10`), `status_label`, `updated_at`.
6. **`billing_invoices`** *(Web Portal Only — per ADR-0003)*: `id`, `user_id` (FK CASCADE), `plan_code`, `amount`, `currency`, `bank_details_json`, `status` (`draft | submitted | verified | rejected`), `payment_proof_url`, `transaction_reference`, `submitted_at`, `verified_by`, `verified_at`, `rejection_reason`.

---

## 3. Exact REST & WebSocket Contract Required by Mobile

All endpoints below match the exact requests and expected responses implemented in `mobile-app/driver-safety/src/seams/backendTransport.ts` (`FastApiTransportAdapter`) and `src/seams/inferenceSource.ts` (`ServerWsFrameAdapter`).

### 3.1 Auth, Google/Apple OAuth, Password Reset, Consent & Account Deletion

| Method & Path | Request Payload | Expected Response / Behavior |
|---|---|---|
| `POST /api/auth/login` | `{ email, password, device_id? }` *(make `role` optional)* | `200` `{ access_token, refresh_token, user }` |
| `POST /api/auth/oauth/google` | `{ id_token, device_id, email?, name? }` | Verify Google ID token signature & audience; find/create `driver` account; return `200` `{ access_token, refresh_token, user }` |
| `POST /api/auth/oauth/apple` | `{ id_token, device_id, email?, name? }` | Verify Apple JWT against Apple JWKS; match by Apple `sub` (supports private relay emails); return `200` `{ access_token, refresh_token, user }` |
| `POST /api/auth/refresh` | `{ refresh_token, device_id? }` | Rotate refresh token for that `device_id` only; return `200` `{ access_token, refresh_token, user }` |
| `POST /api/auth/forgot-password` | `{ email }` | Send 6-digit OTP/code via email; return `200` `{ message }` |
| `POST /api/auth/reset-password` | `{ email, code, new_password }` | Verify code & expiry, update password hash, revoke old refresh tokens |
| `POST /api/auth/change-password` | `{ current_password, new_password }` | Verify `current_password` and update password hash |
| `POST /api/auth/consent` | `{ policyVersion, consentType, acceptedAt, accepted }` | Persist `ConsentRecord` row for authenticated user |
| `DELETE /api/auth/account` | `{ verification? }` *(Bearer JWT)* | Mandatory Apple 5.1.1(v) & Play Store deletion. Verify password (if password account) or recent auth; cascade-delete user, Trips, Safety Alerts, telemetry, preferences, push tokens, consent records, and refresh tokens. |

### 3.2 Hybrid Mode (`on_device` vs. `server`) & Offline Batch Sync

| Endpoint | Purpose & Contract |
|---|---|
| `POST /api/sessions/{id}/events/batch` | **Offline Sync Ingestion (ADR-0002)**: Accepts `{ trip: Trip, telemetry: TelemetryPoint[], alerts: SafetyAlert[] }`. Note `{id}` may be `LOCAL-*` on first offline sync; backend must match/upsert idempotently by `trip.clientUuid` and `alert.clientUuid`, increment `free_trips_used` once per new `clientUuid`, persist `mileage`, and return the canonical server `Trip` JSON. |
| `POST /api/sessions/{id}/stop` | Stop Trip regardless of `safety_state` (`warning` / `critical` / `paused`). Returns completed `Trip`. |
| `WS /ws/monitor/{session_id}?token=<jwt>` | **Hybrid `EXPO_PUBLIC_INFERENCE_MODE=server` (ADR-0001)**: Mobile throttles frames to `<= 4 FPS` sending `{ frame: base64 }`. Backend validates JWT before accept, preserves calibration across brief reconnects, evaluates millisecond thresholds off-thread, and emits `{ type: "metrics", faceDetected, faceConfidence, drowsiness: { ear, mar }, distraction: { yaw, pitch, roll } }` or `{ type: "error", message }`. |

### 3.3 Driver Preferences, Profile & Acknowledgements

| Method & Path | Contract |
|---|---|
| `GET /api/driver/preferences` | Returns `DriverPreferences` (`preset`, `thresholds`, `voicePromptsEnabled`, `chimeVolume`, `hapticsEnabled`, `autoNightMode`, `optInMileage`). |
| `PUT /api/driver/preferences` | Validates & clamps thresholds against `FleetPolicyBounds`, persists, and returns updated `DriverPreferences`. |
| `PATCH /api/driver/profile` | Body `{ name?, vehicle_id?, phone? }`. Updates account and returns `UserResponse` (`id, name, email, role, vehicle_id, phone, avatar, is_active`). |
| `PATCH /api/alerts/{id}/acknowledge` | Sets `driver_acknowledged_at` (for Drivers) or `admin_triage_status = "cleared"` + `triage_note` (when called with `{ note, triage_status: "cleared" }` by Admin) and returns updated `SafetyAlert`. |

### 3.4 Fleet Admin Operations, Escalation, Push & Live Stream

| Method & Path | Contract |
|---|---|
| `PATCH /api/alerts/{id}/escalate` | Body `{ note?, triage_status: "escalated" }`. Sets `admin_triage_status = "escalated"`, persists `triage_note`, triggers escalation notification, and returns updated `SafetyAlert`. |
| `GET /api/admin/alerts` | Add `triage_status` query param (`pending \| cleared \| escalated`) alongside `category`, `severity`, `page`, `limit`. |
| `POST /api/devices/push-token` / `DELETE /api/devices/push-token` | Body `{ token, platform }`. Stores APNs/FCM token; backend pushes critical alerts to active Fleet Admins when trips emit `critical` alerts. |
| `WS /ws/dashboard/admin?token=<jwt>` | Admin-authenticated socket emitting `{ type: "alert_created", alert }` and `{ type: "trip_updated", trip }`. |
| `GET /api/admin/analytics?time_range=7d\|30d\|90d` | Align response keys with mobile `FleetAnalyticsData` (`range`, `fleetSafetyScore`, `totalHoursMonitored`, `criticalSeverityRatio`, `totalAlerts`, `totalTrips`, `scoreTrend`, `categoryBreakdown`, `hourlyCurve`). |

### 3.5 Store-Compliant Billing Split (ADR-0003)

- **Mobile App (Read-Only)**:
  - `GET /api/billing/status` → `{ tier: "free" | "pro", freeTripsUsed: number, freeTripsLimit: number, statusLabel: string, syncedAt: string }`
  - *Rule*: Mobile never requests invoices, bank details, or payment uploads.
- **Web Portal Only (`web-app` — Manual Bank Transfer & Verification)**:
  - `POST /api/billing/invoices` — Customer generates a paid-plan Invoice with bank account transfer details (`amount`, `currency`, `bank_details_json`).
  - `GET /api/billing/invoices` & `GET /api/billing/invoices/{id}/download` — Downloadable Invoice view/PDF.
  - `POST /api/billing/invoices/{id}/proof` — Customer uploads transaction proof / reference and marks Invoice as `"submitted"` (paid from customer side).
  - `GET /api/admin/billing/invoices` & `PATCH /api/admin/billing/invoices/{id}/verify` — Admin reviews uploaded proof (`approved` / `rejected`); approving sets `plan_entitlements.tier = "pro"` so the user's mobile app unlocks automatically via `GET /api/billing/status`.

### 3.6 Health, Mobile Config & Data Export

- `GET /health`: Execute real DB `SELECT 1` probe and return service readiness.
- `GET /api/config/mobile`: Return `{ minIosVersion, minAndroidVersion, fleetPolicyBounds, maintenanceBanner? }`.
- `GET /api/auth/export-data` *(P2)*: Full personal data export (JSON/CSV).

---

## 4. Phase 2 Implementation & Verification Sequence

1. **Alembic Migration**: Add new columns/tables (`Section 2`) and seed `plan_entitlements` for existing users.
2. **P0 Core Fixes**: Fix `sessions.py`, `auth.py` (optional role + multi-device refresh + UTC/email fixes), `security.py`, and WebSocket auth + async CV offload.
3. **Auth & Compliance Routes**: Implement Google/Apple OAuth verification, forgot/reset/change password, consent recording, and `DELETE /api/auth/account`.
4. **Sync, Hybrid WS & Preferences**: Implement `POST /api/sessions/{id}/events/batch`, driver preferences/profile, and millisecond thresholds on `/ws/monitor/{id}`.
5. **Admin Triage, Push & Web Billing**: Implement `escalate`, APNs/FCM push dispatch, and Web-Portal-only invoice/proof/verification endpoints.
6. **End-to-End Parity Test**: Switch `mobile-app/driver-safety/.env` to `EXPO_PUBLIC_BACKEND_MODE=fastapi`, test both `EXPO_PUBLIC_INFERENCE_MODE=on_device` and `server`, and verify offline-to-online Trip flush, Apple/Google sign-in, Alert Escalate vs. Mark Safe, and Web Invoice → Admin Verify → Mobile Pro Entitlement unlock.

---

## 5. Change Log & Future Amendments

*Append any new backend requirements arising from upcoming mobile, web, or AI updates here:*

| Change ID | Date | Triggered By | Summary | Status |
|---|---|---|---|---|
| `CHG-001` | 2026-12-08 | Mobile App v1.0 Completion | Initial post-mobile backend delta covering P0 fixes, dual `on_device`/`server` hybrid WS, offline SQLite idempotent batch sync, Google/Apple OAuth, App Store compliance (`DELETE /account`, consent, read-only billing status), Admin triage/push, and Web-only Invoice & Payment Proof verification. | Completed |
| `CHG-002` | *TBD* | *Future changes* | *Reserve for upcoming backend additions (e.g., Phase 2 Weapon Detection weights + encrypted snapshot evidence, real-time video/telemetry retention policies).* | Planned |
