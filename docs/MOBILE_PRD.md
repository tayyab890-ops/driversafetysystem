# DriveGuard AI — Mobile Application Product Requirements Document (PRD)

## Problem Statement

Drivers and Fleet Admins currently rely on a desktop-first web application that breaks down both ergonomically on smartphones and operationally inside moving vehicles:

- **Unusable Mobile Shell & In-Vehicle Hazards**: Fixed wide sidebars consume over half of phone screen width, modals clip off-screen, no screen wake lock prevents display sleep mid-Trip, bright default surfaces cause nighttime windshield glare, and iOS silent switches mute critical fatigue alarms.
- **Cluttered & Misleading Monitoring Experience**: The monitoring screen exposes production simulation buttons, raw computer-vision decimals, unpersisted settings sliders with inverted labels, and a multi-step stop confirmation modal that requires too much attention while driving.
- **Cellular Bandwidth, Heat & Tunnel Blindness**: Continuous 14 FPS camera uploads consume over a gigabyte per hour, overheat dashboard-mounted phones, drop safety protection in tunnels or dead zones, and rely on frame-counted thresholds that delay alerts when frame rate drops.
- **Broken Operational & Fleet Workflows**: Warning and critical Trips cannot be stopped due to lifecycle-vs-safety state coupling; Fleet Admins see fabricated telemetry and a broken Escalate button that resolves Safety Alerts instead of escalating them; and single-session login kicks users off one device when signing into another.
- **Store Compliance Blockers**: Missing permanent Account deletion, missing Sign in with Apple alongside social login, missing biometric consent records, orphaned mock admin screens, and any in-app bank-transfer or Payment Proof upload flow would cause immediate rejection by Apple App Store and Google Play reviewers.

## Solution

Build a unified, native iOS and Android mobile application for DriveGuard AI that serves both **Drivers** and **Fleet Admins** through role-gated native tab navigation and an automotive-grade **"Calm Precision"** design system:

- **Native Onboarding & Compliant Identity**: A concise 3-step onboarding flow with safety disclaimers, transparent camera and notification priming, and recorded Consent Records; Email/Password, Google Sign-In, and Sign in with Apple; concurrent multi-device Device Sessions; real password recovery; and permanent in-app Account deletion.
- **Pre-Trip Check & OLED Automotive Drive Mode**: Drivers align their mounted camera in portrait or landscape, confirm their vehicle and optional GPS Mileage tracking, run quick Calibration, and enter a distraction-free OLED Drive Mode featuring a single glanceable Safety Halo, plain-English prompts, collapsible mirrored preview or Audio-Only dim mode, a 1.5-second Hold-to-End control, and urgent backgrounding pause notifications.
- **Env-Switchable Dual Inference & Offline-First Trips**: Default on-device face-landmark inference runs locally in elapsed milliseconds with thermal throttling protection, while an environment-switchable server-streaming adapter remains available for QA/fallback. Drivers can start, run, and complete Trips completely offline via a local SQLite queue that syncs automatically on reconnect.
- **Non-Blocking Audio & Haptic Intervention**: Priority-preempted tonal chimes, optional short spoken voice prompts, and synchronized haptics bypass the iOS silent switch, duck background navigation or music, include a Bluetooth wake-up preamble, and clean up reliably on pause or exit.
- **Truthful Driver History & Read-Only Plan Entitlement**: Calm Driver Home, paginated Trips and Safety Alerts with Driver Acknowledgement, truthful Weekly Reports with native OS Share Sheet CSV/PDF export, persisted Sensitivity Presets bounded by Fleet Policy Bounds, and a read-only Plan Entitlement indicator (keeping Invoices and Payment Proofs strictly on the Web Portal).
- **Actionable Fleet Admin Mobile Ops**: Live Fleet overview merging active and completed Trips with real-time updates and stuck-Trip termination, push-backed Alert Triage separating Mark Safe from real Escalation with triage notes, Driver Directory with detailed profiles and one-tap phone calling, and 7/30/90-day fleet analytics.

## User Stories

### Onboarding, Permissions & Store Compliance

1. As a first-time user, I want a brief onboarding flow explaining that DriveGuard AI is a driving assistance tool rather than an autonomous safety guarantee, so that I understand its limits before my first Trip.
2. As a first-time user, I want plain-English rationale before the OS camera and notification permission prompts appear, so that I understand why access is requested without seeing unnecessary microphone prompts.
3. As a Driver, I want to review and accept an explicit facial-analysis Consent Record before camera capture starts, so that I know whether video stays on my device and how telemetry is stored.
4. As a user who previously denied camera or notification permissions, I want a clear recovery prompt with a direct button to open OS App Settings, so that I can enable permissions without guesswork.
5. As an Account holder, I want to permanently delete my Account and associated driving data from inside Settings after re-authenticating, so that I control my personal data in compliance with App Store and Play Store rules.

### Authentication & Multi-Device Identity

6. As a returning Driver or Fleet Admin, I want to sign in with my email and password and land directly in my role's workspace, so that I reach my tools immediately.
7. As an iOS or Android user, I want to sign in or sign up using Google Sign-In or Sign in with Apple with equal visual prominence, so that I can onboard quickly with a trusted identity provider.
8. As a new Driver, I want to register an Account with my name, email, strong password, and optional vehicle identifier without seeing deceptive Admin registration options, so that self-signup is honest and clear.
9. As an Account holder who forgot my password, I want to request a real reset code or token by email and set a new password, so that I can regain access without fake confirmation screens.
10. As a Driver who uses both the Web Portal and the mobile app, I want concurrent Device Sessions across devices, so that signing in on my phone does not log me out of my web browser.
11. As an active user, I want expired access credentials to refresh silently and reliably even when multiple screens load at once, so that I am never randomly kicked back to the sign-in screen.
12. As an authenticated user, I want to sign out cleanly from Settings, clearing sensitive device credentials and stopping any active audio or monitoring state, so that my Account stays secure on shared hardware.

### Driver Home & Read-Only Plan Entitlement

13. As a Driver, I want a calm Home tab showing my current Safety Score ring, one primary Start Drive button, today's summary metrics, my last Trip, and my top three recent Safety Alerts, so that I can review readiness in seconds before driving.
14. As a free-tier Driver, I want to see my read-only Plan Entitlement status and remaining free monitoring quota on Home or Settings, so that I know when my free allowance is running low without encountering prohibited mobile payment or Invoice links.
15. As a paid-plan Driver provisioned externally on the Web Portal, I want my mobile Plan Entitlement to reflect my active Pro tier once verified by a Fleet Admin, so that I can monitor Trips seamlessly on mobile.

### Pre-Trip Setup & Automotive Drive Mode

16. As a Driver preparing to drive, I want a Pre-Trip Check screen to align my mounted face in a mirrored camera preview, confirm my vehicle, test my audio output, and run a 3-second Calibration, so that Drive Mode starts accurately.
17. As a Driver, I want to opt in to GPS Mileage tracking for Trips without making location permission mandatory for core drowsiness monitoring, so that my Trip distance is accurate only when I consent.
18. As a Driver with a dashboard or windshield mount, I want Drive Mode to support both portrait and landscape orientations cleanly inside safe areas, so that I can mount my phone however my cab allows.
19. As a Driver at night, I want Drive Mode to use a true-black low-glare OLED theme automatically or on demand and keep my screen awake, so that windshield reflection does not distract me and my phone never locks mid-Trip.
20. As a Driver in Drive Mode, I want one large, high-contrast Safety Halo and plain-English status ("Focused", "Eyes Closing", "Look Ahead") instead of tiny raw numbers, so that I can understand my status in under two seconds.
21. As a Driver who prefers minimal visual distraction, I want to collapse the camera preview into a small Picture-in-Picture corner or switch to an Audio-Only dim mode after Calibration, so that the screen stays unobtrusive.
22. As a parked Driver or evaluator, I want an optional Telemetry Details sheet accessible only when paused or parked to inspect live eye-openness and head-pose metrics, so that diagnostic numbers stay out of my view while driving.
23. As a Driver ending a Trip, I want a 1.5-second Hold-to-End primary control instead of a two-step confirmation popup, so that I cannot accidentally end monitoring with a bump while avoiding complex dialogs.
24. As a Driver taking a break, I want a large Pause/Resume button that immediately halts camera capture, frame uploads, and active alarms, so that my device rests cleanly during stops.
25. As a Driver who switches apps or locks my phone mid-Trip, I want Drive Mode to pause camera capture immediately and send an urgent local notification and chime reminding me to reopen the app, so that I never falsely assume I am still being monitored.

### Safety Detection, Dual Inference & Offline Resilience

26. As a Driver, I want drowsiness, microsleep, distraction, and face-absent detection to run on-device by default using elapsed millisecond thresholds, so that alerts stay accurate regardless of frame rate or cellular signal.
27. As a QA engineer or operator, I want to switch the detection pipeline between on-device inference and server-streamed inference via environment configuration, so that we can verify parity or fall back without rewriting screen logic.
28. As a Driver driving in hot sunlight, I want the app to detect OS thermal pressure and automatically step down processing rate or suggest Audio-Only dim mode, so that my phone does not overheat and shut down.
29. As a Driver starting a route in an underground garage or rural dead zone, I want to start, run, and complete a Trip completely offline, so that cellular outages never leave me unprotected or lose my Trip log.
30. As a Driver whose phone regains cellular connectivity, I want locally queued Trips, telemetry summaries, Mileage, and Safety Alerts to sync idempotently in the background, so that my history and fleet dashboard catch up automatically.
31. As a drowsy or distracted Driver, I want immediate tonal chimes, optional short spoken voice prompts, and haptics that override the iOS silent switch, duck navigation or music, and prepend a Bluetooth wake-up tone, so that I never miss an alert over car audio.
32. As a Driver exiting Drive Mode or navigating away during an active alarm, I want all audio loops, timers, and camera streams to stop immediately, so that phantom sirens never continue playing.

### Driver History, Reports & Preferences

33. As a Driver, I want a History tab segmented into Trips, Safety Alerts, and Reports with real pagination and pull-to-refresh, so that I can browse all past activity without artificial limits.
34. As a Driver reviewing a completed Trip, I want to tap any Trip row to view its Safety Score breakdown, duration, Mileage, and timeline of Safety Alerts, so that I understand what affected my score.
35. As a Driver reviewing Safety Alerts, I want to filter by category and severity, search by keyword, inspect sensor context, and submit a Driver Acknowledgement with clear feedback if a network error occurs, so that my alert log is reliable.
36. As a Driver viewing Weekly Reports, I want honest compliance summaries matching my actual metrics and touch-friendly charts, plus native OS Share Sheet export to CSV or PDF, so that I can share accurate reports easily.
37. As a Driver, I want to pick a Sensitivity Preset (`strict`, `balanced`, or `relaxed`) or fine-tune thresholds within my Fleet Policy Bounds and have them persist to my Account, so that settings actually take effect on future Trips.
38. As a Driver, I want to edit my name, assigned vehicle, and contact phone number and toggle voice prompts, volume, haptics, and Auto-Night mode in Settings, so that my profile and cab preferences stay current.

### Fleet Admin Operations

39. As a Fleet Admin, I want an Overview tab showing real-time Fleet Pulse KPIs, active critical Safety Alerts, and quick driver search without fake placeholder telemetry, so that I have an accurate mobile command view.
40. As a Fleet Admin, I want a unified Live Fleet tab segmented into Active Now and Completed Trips with live updates and the ability to stop a stuck Trip (even in `warning` or `critical` state), so that active operations stay clean.
41. As a Fleet Admin, I want a dedicated Alerts tab with an unread badge, unresolved/severity/category filters, and APNs/FCM push notifications for critical Safety Alerts, so that urgent incidents reach me even when the app is closed.
42. As a Fleet Admin triaging a Safety Alert, I want distinct **Mark Safe** and **Escalate** actions (with a triage note) that preserve the difference between clearing a false positive and escalating a genuine incident, so that escalation works properly.
43. As a Fleet Admin, I want to search Drivers, enroll new Drivers (persisting phone numbers), view a Driver's detail history, toggle their active/suspended status, and tap **Call Driver** directly from an alert or profile, so that I can intervene immediately on the road.
44. As a Fleet Admin, I want a 7-day, 30-day, and 90-day Fleet Analytics view with clean mobile charts and native Share Sheet CSV/PDF export, so that I can monitor fleet safety trends away from my desk.

### Accessibility & Visual Restraint

45. As a user with low vision or motion sensitivity, I want readable typography at 12pt or larger, Dynamic Type support on non-driving screens, WCAG AA/AAA contrast, VoiceOver/TalkBack labels, and Reduce Motion respect, so that the app is accessible to every user.
46. As any user, I want a calm, native mobile interface with zero decorative blobs, zero perpetual pulsing dots, zero production demo-simulation buttons, and zero unbacked placeholder screens, so that every indicator on screen is trustworthy.

## Implementation Decisions

### Deep Module Architecture & Caller Interfaces

All mobile domain logic is encapsulated into six deep **modules**, each hiding complex state, invariants, and OS/network mechanics behind a small **interface**:

- **`AuthSession` module**: Owns Account authentication (Email/Password, Google Sign-In, Sign in with Apple), concurrent multi-device Device Sessions, secure hardware-vault token storage, single-flight silent refresh on `401` responses, password reset initiation/completion, versioned Consent Record persistence, and permanent Account deletion. Exposes a small interface: session retrieval, password/Google/Apple sign-in, Driver registration, password reset, consent recording, account deletion, sign-out, and state subscription.
- **`InferenceEngine` module**: Owns the environment-switchable inference pipeline (`on_device` default vs. `server` mode), initial baseline Calibration retention across reconnects, elapsed-millisecond drowsiness (`≥ 1100 ms`), microsleep (`≥ 1800 ms`), distraction (`≥ 800 ms`), and face-absent state machines, thermal pressure FPS step-down, and composite 0–100 Safety Score calculation bounded by Fleet Policy Bounds and Driver Sensitivity Presets. Exposes `start`, `ingestFrame`, `recalibrate`, `pause`, `stop`, and `subscribe`. Never synthesizes fake healthy metrics when detection fails.
- **`SyncQueue` module**: Owns the offline-first local SQLite ledger for Trips, ~1 Hz downsampled telemetry summaries, opt-in GPS Mileage accumulation, Driver Acknowledgements, and Admin Triage updates. Separates Trip Lifecycle State (`active`, `paused`, `completed`) from Safety State (`normal`, `caution`, `warning`, `critical`), assigns idempotent client UUIDs so Trips can start and finish offline, and flushes queued records with exponential backoff upon reconnection. Exposes Trip lifecycle operations, alert logging/triage, paginated query readers, manual flush, and sync status.
- **`AudioAlertEngine` module**: Owns priority preemption (`critical > high > medium > low`), per-category cooldowns, continuous alarm lifecycles with guaranteed cleanup on pause or unmount, iOS silent-switch bypass, background music/navigation audio ducking, Bluetooth HFP/A2DP wake-up preamble, distinct tonal chimes, toggleable spoken voice prompts, and synchronized device haptics. Exposes `trigger`, `clear`, `stopAll`, `testChime`, and `configure`.
- **`PlanEntitlement` module**: Owns read-only Plan Entitlement state (`free` vs. `pro`) and remaining free usage quota with offline caching. Enforces the strict store-compliance boundary that zero payment gateways, Invoices, bank-transfer instructions, or Payment Proof upload controls exist inside the mobile app. Exposes `getEntitlement`, `canStartTrip`, and `refresh`.
- **`FleetOperations` module**: Owns Fleet Admin real-time fleet event subscription, unified active/completed Trip queries, stuck-Trip termination, Driver Directory search/enrollment/detail/status toggling, Alert Triage (`cleared` vs. `escalated` with note), 7d/30d/90d fleet analytics, push notification token lifecycle, and native Share Sheet report formatting.

### Minimal Seam & Adapter Strategy

To maximize leverage and keep tests fast and refactor-proof, all external I/O crosses exactly **four external seams**:

1. **`BackendTransport` seam** *(Remote-owned REST + WebSocket)*: Satisfied by a production HTTP/WSS **adapter** and an in-memory **adapter** used for automated tests and Phase 1 mobile-first execution prior to Phase 2 backend updates.
2. **`InferenceSource` seam** *(Camera & Vision input)*: Satisfied by the default on-device MediaPipe/VisionCamera **adapter**, the environment-switchable server WebSocket frame **adapter**, and a synthetic frame **adapter** for deterministic testing.
3. **`DevicePlatform` seam** *(OS Hardware & Capabilities — secure vault, audio/TTS/haptics, opt-in GPS location, push notifications, wake lock, thermal monitor, app lifecycle)*: Satisfied by the native iOS/Android Expo **adapter** and a fake platform **adapter** for testing.
4. **`OAuthIdentity` seam** *(Third-party identity providers)*: Satisfied by native Google and Apple sign-in **adapters** and a fake identity **adapter** for testing.

Inside `SyncQueue`, SQLite is treated as a **local-substitutable** internal dependency tested directly against an in-memory SQLite instance rather than introducing an extra repository seam.

### "Calm Precision" Design System & Automotive UX Decisions

- **Navigation**: Role-scoped native tabs (`Home`, `Drive`, `History`, `Settings` for Drivers; `Overview`, `Live Fleet`, `Alerts` with badge, `Manage` for Fleet Admins). Zero fixed sidebars and zero web marketing landing pages.
- **Themes & Contrast**: Day Mode, Night Mode, and true-black OLED Drive Mode (auto-enabled at dusk or inside Drive Mode) achieving WCAG AAA (`≥ 7:1`) contrast in Drive Mode and AA elsewhere.
- **Typography & Touch Targets**: Native system typography (`SF Pro` / `Roboto`) with tabular numerals on all timers, scores, and counts; strict `12pt` minimum font floor; Dynamic Type up to 200% on non-driving screens; minimum `48pt` standard touch targets and `56–64pt` Drive Mode targets.
- **Restrained Surfaces & Motion**: Flat tonal hierarchy with `1px` hairline borders; native glass blur restricted strictly to iOS floating bars/pills with high-contrast solid Android fallback; zero decorative blobs, zero idle pulsing dots, and full Reduce Motion compliance.

### Store Compliance & Security Invariants

- **Apple 3.1.1 & Google Play Payments**: Mobile displays read-only Plan Entitlement only; all Invoice downloads, bank-transfer details, Payment Proof uploads, and Admin payment verifications live exclusively on the Web Portal.
- **Apple 4.8 & 5.1.1(v)**: Offering Google Sign-In mandates Sign in with Apple with equal visual prominence; permanent in-app Account deletion cascades removal of user, Trips, Safety Alerts, telemetry, Consent Records, and Device Sessions.
- **Apple 2.5.4 & Minimal Permissions**: Camera runs strictly in the foreground; backgrounding immediately pauses detection and fires an urgent local reminder notification. Microphone permissions are never requested; GPS location permission is requested only when the user opts in to Mileage tracking.
- **Token Security**: Tokens reside solely in the OS hardware Keychain/Keystore via `DevicePlatform`, protected by a single-flight `401` refresh mutex. No demo credentials are bundled in production builds.

### Phase 1 Mobile-First vs. Phase 2 Backend Contract

Per stakeholder decision, mobile development proceeds first against the `BackendTransport` seam while documenting the exact backend contract changes deferred to Phase 2:
- Decouple Trip Lifecycle State from Safety State so stopping `warning` or `critical` Trips succeeds and reconnection deduplicates across all non-completed states.
- Enforce JWT authentication on all monitoring and dashboard WebSockets, support multi-device Device Sessions, fix SQLite timezone comparison, normalize emails, and remove hardcoded secret and simulated telemetry fallbacks.
- Add backend capabilities for Account deletion, Google/Apple OAuth verification, real password reset, Consent Records, persisted Driver preferences, persisted Driver phone numbers, push-notification device tokens, idempotent batch offline telemetry/alert ingestion, real Alert Escalation with triage notes, read-only Plan Entitlement status, and Web-only Invoice/Payment Proof workflows.

## Testing Decisions

### Testing Philosophy

Tests exercise **external observable behavior** through each **module's interface** across the four external **seams** (plus real in-memory SQLite inside `SyncQueue`). Tests never inspect private implementation state or layer redundant unit tests over internal helpers, ensuring tests survive internal refactoring.

### Module & Seam Test Matrix

- **`InferenceEngine` (via `InferenceSource` + `DevicePlatform`)**: Verify baseline Calibration retention across simulated disconnects; verify exact millisecond thresholds (`1100 ms` drowsiness, `1800 ms` microsleep, `800 ms` distraction) remain invariant when frame rate drops from 15 FPS to 5 FPS; verify drowsiness-to-microsleep escalation emits a `critical` Safety Alert rather than suppressing it; verify thermal pressure triggers FPS step-down; verify env switching between on-device and server modes; verify invalid frames report an error state instead of fabricating healthy metrics.
- **`SyncQueue` (via in-memory SQLite + `BackendTransport`)**: Verify starting, recording telemetry/Mileage, logging Safety Alerts, and completing a Trip while completely offline; verify idempotent batch flushing on reconnect without duplicate Trips or Alerts; verify stopping a Trip in `warning` or `critical` Safety State; verify Driver Acknowledgement and Admin Triage (`cleared` vs. `escalated` with note) outbox delivery.
- **`AudioAlertEngine` (via `DevicePlatform`)**: Verify higher-priority alerts preempt lower-priority ones; verify silent-switch override and background audio ducking configuration; verify voice prompts obey user toggle; verify all active alarms and timers halt immediately on pause, backgrounding, and unmount.
- **`AuthSession` (via `BackendTransport` + `OAuthIdentity` + `DevicePlatform`)**: Verify Email/Password, Google, and Apple sign-in flows store tokens in secure vault and route by role; verify concurrent `401` responses trigger only one refresh call via the mutex; verify Consent Record submission and full local/remote cleanup on permanent Account deletion.
- **`PlanEntitlement` & `FleetOperations` (via `BackendTransport`)**: Verify free-tier quota gating blocks new Trips cleanly without rendering payment or Invoice controls; verify Fleet Admin Alert Triage keeps `Mark Safe` distinct from `Escalate`; verify stuck-Trip termination and Driver enrollment/status toggling.

### Prior Art in Codebase

Automated behavioral tests already exist in the repository for the web audio alert engine and camera manager lifecycle (testing cooldowns, priority preemption, and hot-swap fallback) as well as backend integration tests for drowsiness/distraction calibration, auth flows, and driver/admin dashboards. Mobile tests follow this same behavioral verification style at the higher deep-module interfaces.

## Out of Scope

- **Weapon / Threat Detection**: Deferred to Phase 2 until real trained model weights and encrypted evidence snapshot pipelines exist; excluded from v1 mobile UI and store descriptions.
- **Mobile Billing UI, Invoices & Payment Proofs**: In-app payment gateways, downloadable Invoices, bank-transfer instructions, and Payment Proof uploads are excluded from mobile and live solely on the Web Portal.
- **Orphaned Mock Admin Screens**: System Health, AI Model Registry, and unpersisted Governance Settings pages from the web codebase are excluded from v1 mobile.
- **Background Camera Monitoring**: Continuous background facial capture while the app is minimized or screen-locked is excluded to comply with OS platform rules and App Store Guideline 2.5.4.
- **Marketing Landing Content**: Public web hero animations, fake demo consoles, and production simulation buttons are excluded from the mobile app.
- **Phase 2 Backend Implementation**: Modifying the Python backend server and Web Portal billing screens is deferred until after the Phase 1 mobile build.

## Further Notes

- **Related Documents**: Full 18-route audit, store compliance matrix, screen tree, and backend API delta live in the aligned Mobile SRS; domain terminology is locked in the root `CONTEXT.md`; key architectural trade-offs are recorded in the three accepted ADRs (`0001` Dual Inference Engine, `0002` Offline-First Sync Queue, `0003` Web-Only Invoice Provisioning).
- **Defaulted Decisions**: Audio intervention defaults to tonal chimes + toggleable short voice prompts + haptics overriding silent mode; sensitivity defaults to Fleet Policy Bounds with Driver presets and immediate pause + notification on backgrounding.
- **Next Recommended Step**: Run `/to-issues` in this same conversation to decompose this PRD into independently-grabbable tracer-bullet vertical slices saved locally for implementation.
