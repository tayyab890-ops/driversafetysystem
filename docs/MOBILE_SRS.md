# DriveGuard AI — Mobile Application Software Requirements Specification (SRS)

**Document Version:** v1.0 (Stakeholder-Aligned Baseline)  
**Date:** December 5, 2026  
**Target Directory:** `mobile-app/driver-safety`  
**Baseline Audited:** `web-app/` (Next.js 16.4.6), `backend/` (FastAPI), and `mobile-app/driver-safety/` (Expo SDK 58)

---

## 1. Document Control, Vision & Existing Stack

### 1.1 Purpose & Product Vision
This Software Requirements Specification defines the functional, UX, architectural, security, and store-compliance requirements for bringing **DriveGuard AI** from its existing web portal (`web-app/`) to a native iOS and Android mobile application (`mobile-app/driver-safety/`).

The mobile application is **not** a miniature web wrapper or a port of the web app's decorative claymorphic/HUD visuals. It is an automotive-grade safety tool for drivers and an actionable triage companion for fleet managers, engineered for:
- **Zero-distraction in-vehicle safety**: High-contrast, glanceable status, large touch targets, uninterrupted audio/haptic alerts, and offline-resilient detection.
- **Calm precision**: Quiet, native platform aesthetics (iOS HIG & Material Design 3) free of artificial "AI-slop" clutter, fake telemetry, or dead controls.
- **Strict store compliance**: Full adherence to Apple App Store Review Guidelines and Google Play Store Policies from day one.

### 1.2 Target Platforms & Existing Mobile Scaffold
Audited from `mobile-app/driver-safety/package.json` and `mobile-app/driver-safety/app.json`:
- **Minimum OS Targets**: iOS 16.0+ and Android 11+ (API 30+, targeting API 35+).
- **Existing Scaffold**:
  - `expo`: `~58.1.1`, `react-native`: `0.88.1`, `react`: `19.3.0`, `typescript`: `~6.0.3`
  - `expo-router`: `~58.0.34` (`NativeTabs`, `typedRoutes: true`, `reactCompiler: true`)
  - Animation & UI primitives: `react-native-reanimated` (`4.7.1`), `react-native-worklets` (`0.13.0`), `react-native-gesture-handler` (`~3.3.0`), `expo-glass-effect` (`~58.0.6`), `expo-symbols` (`~58.0.5`), `@expo/ui` (`~58.1.0`)
  - URL scheme: `driversafety`, automatic light/dark appearance (`userInterfaceStyle: "automatic"`).

### 1.3 User Personas
1. **Driver (Commercial or Personal)**: Mounts phone on dashboard/windshield, starts a monitored drive in 1–2 taps, relies on immediate audio/haptic intervention during fatigue or distraction, reviews post-trip scores/alerts, and manages personal preferences and privacy consent.
2. **Fleet Operations Admin / Dispatcher**: Monitors active drivers on the go, receives urgent critical-incident notifications, triages/escalates or clears alerts, calls drivers directly, enrolls or suspends drivers, and checks 7/30/90-day fleet trends.

### 1.4 Delivery Flow (`/ask-matt` Routing & Build Sequence)
1. **Completed**: Deep `web-app` + `backend` audit, initial SRS draft, and 3-round stakeholder alignment interview (`docs/MOBILE_SRS.md` v1.0).
2. **Optional `/prototype`**: Validate on-device camera/MediaPipe frame processor performance, env-switchable inference transport (`on_device` vs `server`), and Drive Mode ergonomics on physical iOS/Android hardware.
3. **`/to-prd` → `/to-issues` → `/implement` (Mobile-First Execution per Decision #12)**:
   - **Phase 1 (Mobile App First)**: Build `mobile-app/driver-safety` against clean repository/transport adapters and local SQLite persistence so every flow works end-to-end (including offline trips, on-device/server-switchable inference, Apple/Google/Email auth UI, Driver & Admin workflows, and Store compliance).
   - **Phase 2 (Backend & Web Billing Portal Alignment)**: Implement the Backend Prerequisites & API Delta (`Section 7`) plus the Web Portal B2B invoice/bank-transfer verification workflow (`web-app`) and connect live production endpoints.

---

## 2. Exhaustive Audit of Current `web-app` & `backend`

### 2.1 Complete 18-Route Web Audit Matrix (`web-app/app/`)

| Route | File & Size | Data Source | Core User Actions | Critical Defects & Gaps |
|---|---|---|---|---|
| `/` | `app/page.tsx` (1,803 lines) | Static + unused `demoData` | Marketing scroll, static "Simulation" mode selector, CTA links to `/login` or `/driver/monitor` | Broken `/#technology` anchor (`Navbar.tsx:22,79`); dead `MODULE 01-03` `<button>` badges; false `<15ms Edge Inference` & `100% Edge Privacy` claims; contradictory `30FPS`/`60FPS` & `87%`/`86%` numbers; nested `<a><button>` HTML violations; heavy claymorphism + perpetual animations. |
| `/login` | `app/login/page.tsx` (480 lines) | `POST /api/auth/login` | Email/password sign-in, role selection, demo autofill, fake Forgot Password modal | **Hardcoded demo credentials in client bundle (`L94-103`)**; Forgot Password only sets local `forgotSent = true` (`L466`); `rememberMe` checkbox is dead; `Hardware Token Ready` text is false; `select-none` blocks copying errors. |
| `/register` | `app/register/page.tsx` (488 lines) | `POST /api/auth/register` | Name, email, password strength meter, optional vehicle ID | Exposes a `Fleet Admin` toggle (`L284-295`) only to block admin signup on submit (`L71-74`). No email verification or passwordless/OAuth options. |
| `/driver` | `app/driver/page.tsx` (1,182 lines) | `GET /api/driver/dashboard` | View safety score, 4 KPIs, 4-tab analytics, recent alerts, recent sessions, session modal | Never connects to `/ws/dashboard/driver/{id}`; SVG trend line overflows below score `62.5` (`L81`); fake `"100% DOT COMPLIANT"` in modal (`L1153`); green styling hardcoded on Grade C scores (`L342,378`); fake `14ms` / `Top 5%` fallbacks; 3 redundant `/driver/monitor` CTAs. |
| `/driver/monitor` | `app/driver/monitor/page.tsx` (486 lines) | `POST /api/sessions/start`, `stop`, `PATCH /api/alerts/{id}/acknowledge`, WS `/ws/monitor/{id}`, `getUserMedia` | Start/pause/stop session, switch camera, toggle HUD/sound, run demo scenarios, acknowledge alerts | **WS token bug (`L104`)**: reads `'access_token'` instead of `'dg_access_token'` (always empty). **WS host bug (`L106`)**: falls back to `window.location.host` outside localhost. **No Wake Lock**; **14 FPS JPEG `toDataURL`** runs even when paused; `sessionSeconds` never resets on stop; synthetic alert IDs (`'drowsy-active'`) fail DB ack; unmount leaves audio alarms looping; HUD canvas isn't cleared when toggled off; `AlertNotification` clips off-screen `<448px`. |
| `/driver/sessions` | `app/driver/sessions/page.tsx` (313 lines) | `GET /api/driver/sessions?page=1&limit=50` | Inspect trip modal, CSV export | Hardcoded `limit=50` with **no pagination**, no search/date/status filter; KPIs compute over 50 rows only; fabricates `durationMinutes * 0.65` miles fallback; hardcoded `"DOT & OSHA Verified"`. |
| `/driver/alerts` | `app/driver/alerts/page.tsx` (374 lines) | `GET /api/driver/events`, `PATCH /api/alerts/{id}/acknowledge` | Search, filter category/severity, inspect modal, acknowledge alert, CSV export | Hardcoded `limit=100` with no pagination; silent error swallowing on acknowledge failure; non-clickable `sessionId` link; no bulk acknowledge. |
| `/driver/reports` | `app/driver/reports/page.tsx` (227 lines) | `GET /api/driver/reports` | View weekly KPIs, 2 SVG charts, behavioral breakdown, CSV export | **Hardcodes rosy compliance prose** (`"No prolonged microsleep"`, `"zero verified weapons"`) even when metrics are poor (`L191,204,216`); `ChartPanel` has no tooltips and overlaps labels; no PDF export. |
| `/driver/settings` | `app/driver/settings/page.tsx` (251 lines) | Read-only `GET /api/driver/dashboard` | Adjust EAR/Yaw/Grace sliders, test caution chime, toggle sound, "Save" | **100% non-functional stub (`L42-47`)**: Save only shows a 3s toast and plays a chime—zero API or `localStorage` persistence. **Inverted EAR slider labels (`L138-142`)**: `Sensitive (0.24)` on left (`min=0.14`) and `Relaxed (0.16)` on right (`max=0.26`). |
| `/admin` | `app/admin/page.tsx` (1,283 lines) | `GET /api/admin/dashboard`, `PATCH /api/alerts/{id}/acknowledge` | View 6 KPIs, search/filter active sessions, inspect telemetry modal, acknowledge priority alerts | Missing `DashboardHeader` & `ThemeToggle`; **100% fake session telemetry modal** (`0.285 EAR`, `60 MPH`, `468 PTS`); dead `Today/Week/Month` buttons; fake `Cabin Ping` / `Dispatch Voice Alert` / `Log Status` toasts; status filter checks `'warning'/'critical'` mismatching types; white text unreadable in Light Mode. |
| `/admin/monitoring` | `app/admin/monitoring/page.tsx` (1 line) | Re-exports `/admin/sessions` | Identical to `/admin/sessions` | Exact duplicate route of `/admin/sessions`. |
| `/admin/sessions` | `app/admin/sessions/page.tsx` (263 lines) | `GET /api/admin/sessions` | Search sessions, inspect modal, CSV export | **Fake live telemetry claims** (`"0 Packet Loss"`, `"30 FPS"`, `"WSS 1080p"`) with zero WS/video stream; no `stopSession` action; no status filter or pagination. |
| `/admin/drivers` | `app/admin/drivers/page.tsx` (331 lines) | `GET/POST /api/admin/drivers`, `PATCH /api/admin/drivers/{id}/status` | Search drivers, enroll driver modal, activate/deactivate toggle | Ignores existing `GET /api/admin/drivers/{id}` detail API; no Edit/Delete; no pagination; `phone` is never saved in DB (`"N/A"`); uses native `alert()` on error. |
| `/admin/alerts` | `app/admin/alerts/page.tsx` (368 lines) | `GET /api/admin/alerts`, `PATCH /api/alerts/{id}/acknowledge` | Search, filter category/severity, triage modal, CSV export | **Critical defect (`L335-348`)**: Both `Clear / Verified Safe` and `Escalate Incident` call `acknowledgeAlert()` (escalate resolves instead of escalating!). Prompts dispatchers to inspect bounding box image when **no image exists** (`L128,328`); no `acknowledged` filter or pagination; prompt leakage comment at `L120`. |
| `/admin/analytics` | `app/admin/analytics/page.tsx` (222 lines) | `GET /api/admin/analytics?time_range=` | Switch `7d/30d/90d`, view 4 KPIs & 3 charts, CSV export | Charts return `null` when empty/loading (sections vanish); double-nested card on chart 3; header overflows on narrow viewports. |
| `/admin/health` | `app/admin/health/page.tsx` (143 lines) | **100% Mock** (`mockMonitoring`) | View-only | **Orphaned from sidebar**; fabricated `TimescaleDB`, `99.98% SLA`, `18 commercial trucks` strings. |
| `/admin/models` | `app/admin/models/page.tsx` (116 lines) | **100% Mock** (`mockMonitoring`) | Click `Check Updates` -> `window.alert()` | **Orphaned from sidebar**; static `2026-11-20` model cards; zero configuration. |
| `/admin/settings` | `app/admin/settings/page.tsx` (138 lines) | **100% Local State** | Edit webhook/retention/privacy blur, click Save | **Orphaned from sidebar**; zero persistence or API call; lost on page reload. |

### 2.2 Critical Web & Backend Defects Ledger

#### A. Blockers & Lifecycle Bugs
1. **Cannot Stop Warning/Critical Sessions (`backend/app/api/routes/sessions.py:89-90`)**: `POST /api/sessions/{id}/stop` rejects with HTTP `400` if `session.status != "active"`, yet live monitoring (`backend/app/websocket/monitoring.py:301-304`) changes `session.status` to `"warning"` or `"critical"`. `POST /api/sessions/start` (`sessions.py:29-42`) also only checks `status == "active"`, creating duplicate sessions when reconnecting to a `warning`/`critical` session.
2. **Broken Mobile Shell (`web-app/app/driver/layout.tsx:40-52`, `app/admin/layout.tsx:40-52`)**: `DriverSidebar` and `AdminSidebar` are permanently `w-64` (`256px`) with collapse toggles hidden below `md` (`hidden md:flex`), crushing mobile content to ~119px.
3. **WS Token & Host Mismatch (`web-app/app/driver/monitor/page.tsx:104-106`)**: Reads `localStorage.getItem('access_token')` instead of `'dg_access_token'` and ignores `NEXT_PUBLIC_API_URL` for non-localhost hosts.

#### B. Security & Authentication Flaws
4. **Unauthenticated Backend WebSockets (`backend/app/websocket/monitoring.py:46,58,483-508`)**:
   - `/ws/monitor/{session_id}` calls `websocket.accept()` before validating session or token, and skips auth completely if `token` is omitted.
   - Invalid tokens raise an uncaught `HTTPException(401)` leaving a leaked socket reference in `ws_manager.monitor_connections`.
   - `/ws/dashboard/driver/{user_id}` and `/ws/dashboard/admin` have **zero authentication**.
5. **Single-Session Login Revocation (`backend/app/api/routes/auth.py:166-170`)**: Signing in revokes *all* prior refresh tokens for the user, breaking concurrent web + mobile logins.
6. **JWT & Crypto Weaknesses (`backend/app/core/config.py:20,61`, `security.py:38,129-130`, `auth.py:217`)**:
   - Hardcoded fallback `JWT_SECRET` in `config.py`.
   - Missing `exp` claim check (`if exp and exp < time.time()`).
   - PBKDF2-SHA256 runs at 100k iterations (`passlib`/`bcrypt` omitted from `requirements.txt`).
   - SQLite naive-datetime comparison in `/api/auth/refresh` (`auth.py:217`) can throw `TypeError`.
   - `register` (`auth.py:101`) does not `.lower().strip()` email consistently with `admin.py:272`.
7. **Hidden Child Mounting Before Auth Redirect (`web-app/app/driver/layout.tsx:33-35`, `app/admin/layout.tsx:33-35`)**: Renders protected `{children}` inside `div.hidden` while verifying auth, causing child API effects to fire before redirect.
8. **Missing 401 Refresh Mutex (`web-app/lib/api.ts:303-328`)**: Concurrent `401` responses trigger parallel `/api/auth/refresh` token rotations, causing spurious logouts.

#### C. AI & Telemetry Pipeline Bugs
9. **Weapon Detection Is a Stub (`backend/app/ai/threat_detection/detector.py:13-97`, `monitoring.py:267-274`)**: `backend/pretrained_models/` contains zero weights; `analyze_frame()` never executes `cv.dnn` inference and unconditionally returns `CABIN CLEAR` unless `simulate_scenario == "weapon_alert"`, which has **no cooldown** and writes a `SafetyAlert` row on every frame.
10. **Synchronous Event-Loop Blocking (`backend/app/websocket/monitoring.py:119`)**: MediaPipe + OpenCV run synchronously inside `async def monitoring_websocket`, blocking the event loop (~15–40 ms/frame, capping a worker at ~2–4 concurrent drivers).
11. **Silent Fake Telemetry Fallback (`backend/app/ai/face_detection/processor.py:304-327`)**: On MediaPipe import failure, bad image decode, or runtime exception, `_simulated_result()` fabricates healthy `face_detected: True` metrics (`ear: 0.265-0.298`) instead of flagging an error.
12. **Frame-Counted Thresholds (`drowsiness/detector.py`, `distraction/detector.py`)**: Thresholds (`15` frames drowsy, `25` microsleep, `8` distraction) assume a constant ~14–15 FPS. At 5 FPS on cellular networks, a 15-frame threshold delays drowsiness alerts to **3.0 seconds** (~300 ft traveled blind at 70 mph).
13. **Microsleep DB Escalation & Priority Masking (`drowsiness/detector.py:124`, `monitoring.py:244-274`)**: Escalating from Drowsiness (frame 15) to Microsleep (frame 25) never persists a `critical` DB alert because `new_alert_fired` is already `True`. Separately, `if is_drowsy ... elif is_distracted ... elif weapon` drops simultaneous weapon alerts.
14. **Zero Computed Mileage (`sessions.py`, `monitoring.py`)**: `miles_monitored` remains `0.0` in DB; web reports fabricate `durationMinutes * 0.65`.

---

## 3. Workflow Audit Matrix — Keep As-Is vs. Change for Mobile

### 3.1 Flows That Are Right — Implement As-Is (With Mobile-Native Polish)

| Workflow | Web Reference | Why It Works | Mobile Implementation Notes |
|---|---|---|---|
| **Role-Based Sign-In & Routing** | `app/login/page.tsx`, `POST /api/auth/login` | Clean separation between Driver and Admin workspaces with role verification on login. | Preserve email/password sign-in and role-gated routing; store tokens in `expo-secure-store` (Keychain/Keystore) with automatic refresh mutex. |
| **Driver Self-Registration** | `app/register/page.tsx`, `POST /api/auth/register` | Simple onboarding for drivers with password strength feedback and optional Vehicle ID; prevents unauthorized admin self-signup. | Keep Driver-only registration flow; remove the misleading Admin tab entirely (admins are provisioned by ops). |
| **Monitored Driving Session Lifecycle** | `POST /api/sessions/start`, `stop` | Clear start -> live protection -> stop -> summary arc with safety score calculation. | Keep lifecycle state machine; fix backend `/stop` for `warning`/`critical` states and add local pause/resume + offline sync recovery. |
| **Core Safety Detection Domain Model** | `drowsiness/`, `distraction/`, `safety_score.py` | EAR drowsiness + MAR yawning + 6-DOF head pose distraction + face-absent detection + 0–100 score + priority audio preemption are sound domain primitives. | Keep the domain model and severity tiers (`low/medium/high/critical`); convert frame counts to **millisecond time durations** so alerts remain accurate at any FPS. |
| **Driver Alert History & Acknowledge** | `app/driver/alerts/page.tsx` | Category & severity filtering, keyword search, detailed sensor metadata, and explicit acknowledgement build trust and accountability. | Port as-is with mobile filter chips, pagination, bottom-sheet detail view, and real error feedback if acknowledge fails. |
| **Driver Sessions Log & Weekly Reports** | `app/driver/sessions/page.tsx`, `reports/page.tsx` | Drivers value reviewing trip scores, weekly trajectories, and sharing compliance summaries. | Port with real pagination, truthful prose tied to actual data, and native OS Share Sheet for CSV/PDF export. |
| **Admin Core Oversight Workflows** | `/admin/drivers`, `/admin/alerts`, `/admin/analytics` | Searching drivers, enrolling/toggling status, filtering alerts, and viewing 7d/30d/90d fleet trends fit fleet operations well. | Port core workflows with mobile cards, pagination, wired Driver Detail screen, and fixed Escalate vs Resolve separation. |

### 3.2 Flows That Must Change for Mobile — Proposed Solutions

| # | Current Web Flow | Why It Fails on Mobile / In-Vehicle | Proposed Mobile Solution |
|---|---|---|---|
| **1** | **1,803-line Marketing Landing Page (`/`)** | App Store Guideline 4.2 rejects apps whose entry experience looks like a marketing website; drivers opening an app in a cab need immediate utility, not hero car animations. | Replace `/` with a **3-Screen Native First-Run Onboarding**: (1) Concise value + Driving Safety Disclaimer, (2) Camera/Audio/Notification permission priming with plain-English rationale, (3) Sign In / Create Driver Account. Returning authenticated users launch straight into their role's Home tab. |
| **2** | **Fixed `w-64` Desktop Sidebars (`DriverSidebar` / `AdminSidebar`)** | Unusable on 375–430px screens; sidebars consume >60% width and hide nav behind desktop-only collapse controls. | Use **Expo Router `NativeTabs`** (4 thumb-reachable tabs per role): **Driver:** `Home`, `Drive`, `History` (segmented: Trips / Alerts / Reports), `Settings`. **Admin:** `Overview`, `Live Fleet`, `Alerts` (unread badge), `Fleet` (Drivers / Analytics / Account). |
| **3** | **All-in-One Cockpit (`/driver/monitor`)** | Cluttered with 9+ tiny controls, raw EAR/Yaw decimals, production `"Simulate Event"` buttons, 2-step stop confirmation modal, no Wake Lock, fails portrait/landscape mounting, and lets iOS mute switch silence alarms. | Split into **Pre-Trip Check** (mount framing, quick calibration, camera/audio verify, confirm vehicle) + **Automotive Drive Mode** (NHTSA/ISO 15005): `expo-keep-awake` Screen Wake Lock; portrait & landscape support; collapsible PiP mirrored front preview; single high-contrast Safety Halo + plain-English prompt (`"Focused"`, `"Eyes Closing"`, `"Look Ahead"`); raw telemetry hidden behind parked-only toggle; **1.5s Hold-to-End** primary control; simulation moved strictly to `__DEV__`; native audio configured to bypass iOS silent switch, duck music/navigation, and prepend a short Bluetooth wake-up chime + optional TTS voice + `expo-haptics`. On backgrounding, pause capture cleanly and fire an immediate local notification + chime. |
| **4** | **14 FPS Server-Side Base64 JPEG Streaming** | Consumes ~2.6–7.2 Mbps (~1.2–3.2 GB/hr), heats windshield-mounted phones in sunlight, suffers 150–1000+ ms cellular RTT jitter, breaks in tunnels/dead zones, and blocks backend asyncio workers. | **Env-Switchable Dual Inference Architecture** (`EXPO_PUBLIC_INFERENCE_MODE=on_device \| server \| auto`): Default **`on_device`** runs MediaPipe Face Landmarker via VisionCamera Frame Processor (10–15 FPS on GPU/ANE/NNAPI) with **time-based** thresholds (`≥1100 ms` drowsy, `≥1800 ms` microsleep, `≥800 ms` distraction), offline SQLite queue (supporting offline trip starts), and ~1 Hz JSON telemetry sync (`<7 MB/hr`). Optional **`server`** mode retains throttled WS JPEG streaming (3–5 FPS, 320×240) for QA/fallback, selectable via env/config. |
| **5** | **1,182-Line Driver Overview (`/driver`)** | Overwhelms mobile viewports with 15+ dense blocks, 3 duplicate `"Start Drive"` buttons, 9-column horizontal table, and fake `"100% DOT COMPLIANT"` copy. | **Calm Pre-Trip / Post-Trip Home**: Single truthful Safety Score ring, **one** primary `"Start Drive"` button, compact 2×2 Today summary (`Drive Time`, `Trips`, `Alerts`, `Miles/Distance`), Last Trip card, and top 3 Recent Alerts with tap-through to details. |
| **6** | **Non-Functional Driver Settings (`/driver/settings`)** | Save button is a complete stub, EAR slider labels are inverted, and there is no profile editing, privacy consent management, or account deletion. | Persist preferences to backend (`GET/PUT /api/driver/preferences`) + local cache. Offer 3 clear presets (**Strict**, **Balanced**, **Relaxed**) plus an Advanced disclosure with corrected thresholds; add Audio/Voice/Haptics/Auto-Night Mode toggles; add Profile & Vehicle editing, Biometric Consent management, Data Export, and mandatory **Delete Account**. |
| **7** | **Duplicate `/admin/monitoring` & `/admin/sessions` with Fake `30 FPS` Cards** | Duplicate URLs, no real stream, contradictory fake `"30 FPS / 0 Packet Loss / WSS 1080p"` copy. | Merge into a single **Live Fleet** tab with `Active Now` \| `Completed` segments, live `/ws/dashboard/admin` updates, real `End Session` control for stuck sessions, and honest telemetry timestamps/scores (zero fake video labels). |
| **8** | **Dense 7–8 Column Admin Tables (`/admin/drivers`, `/admin/alerts`) & Broken Escalate** | Horizontal scroll tables are unreadable on phones; Driver Detail API is unused; `Escalate Incident` erroneously calls `acknowledgeAlert()`. | Use stacked scannable cards with search, filter chips, pull-to-refresh, and pagination. Tap driver -> full **Driver Detail** screen (`GET /api/admin/drivers/{id}`) + one-tap `Call Driver` (`tel:`). Tapping an alert opens Triage Sheet with distinct **Mark Safe** (`acknowledge`) vs **Escalate** (`PATCH /api/alerts/{id}/escalate` with mandatory/optional note and notification). |
| **9** | **Orphaned Mock Admin Pages (`/health`, `/models`, `/settings`)** | 100% fake static data / `window.alert()` / unpersisted state; shipping them triggers App Store Guideline 2.1 rejection. | **Exclude from v1 mobile release.** Only expose system health status in Admin Settings if backed by a real `/health` DB/service readiness probe. |
| **10** | **Stubbed Weapon / Threat Detection & Missing Mileage** | Zero trained weights or inference code; relies on manual simulation; sends unverified alerts without image evidence; `miles_monitored` is always `0.0`. | **Defer Weapon Detection to Phase 2** (hide completely from v1 mobile UI & store metadata). Add **optional opt-in GPS mileage tracking** during Drive Mode to compute real `miles_monitored` without requiring location permission for core camera monitoring. |
| **11** | **Web Auth Security, Billing & CSV Blob Export** | `localStorage` tokens, single-session revocation, fake Forgot Password, hardcoded demo credentials, no OAuth/Apple Sign-In, no plan quota/billing model, and browser Blob CSV downloads. | Store tokens in `expo-secure-store` with 401 refresh mutex; support **Email + Password, Google Sign-In, and Sign in with Apple**; implement real Forgot/Reset Password; allow free-tier usage + read-only plan/quota display on mobile while **invoice download, bank transfer details, payment-proof upload, and admin payment verification live strictly on the Web Portal** (`web-app`) for Apple 3.1.1 / Google Play compliance; export CSV/PDF via native OS Share Sheet (`expo-sharing`). |

---

## 4. Anti-"AI Slop" Mobile Design System

### 4.1 What We Are Eliminating from `web-app`
- Stacked claymorphic bevel borders + heavy neon/ambient radial blur blobs + `backdrop-blur` overlays on every card.
- Split-brain UI (Claymorphism on `/admin` & `/driver` vs flat `.tactile-raised` on sub-pages).
- ~20+ perpetual `animate-ping`, `animate-pulse`, and `heroCarFloat` animations creating constant false urgency.
- Sci-fi HUD jargon (`"CONSOLE INST-01"`, `"OPERATOR LOCK"`, `"FACIAL MESH HUD • 468 PTS LOCKED"`, `"TELEMETRY SYNTHESIS"`).
- Hardcoded green mint styling on Grade C scores or active violations, `9px` unreadable uppercase labels, and global `select-none`.

### 4.2 Design Direction: "Calm Precision — Automotive Grade"
The interface stays quiet, clean, and legible when everything is normal, reserving high-saturation color, motion, and sound strictly for actionable safety states.

#### Color Tokens
| Token | Day Mode (Light) | Night Mode (Dark) | Drive Cockpit (OLED) | Usage & Contrast |
|---|---|---|---|---|
| `bg.canvas` | `#F6F7F8` | `#0F1419` | `#000000` | Primary background; true black `#000000` in Drive Mode minimizes windshield glare |
| `bg.surface` | `#FFFFFF` | `#171E26` | `#0D1117` | Cards & sheets (`1px` hairline border `#E2E6EA` / `#26303B`) |
| `text.primary` | `#11161B` | `#F2F5F7` | `#FFFFFF` | ≥ 7:1 contrast in Drive Mode, ≥ 4.5:1 elsewhere |
| `text.secondary` | `#525E6B` | `#9BA7B4` | `#B0BAC5` | Supporting metadata, labels (never `<12pt`) |
| `accent.primary` | `#1D63B8` | `#4C9AFF` | `#4C9AFF` | Primary actions, active navigation tint |
| `status.safe` | `#137A4B` | `#34D399` | `#22C55E` | Used *only* when score ≥ 85 and state is normal |
| `status.caution` | `#B45309` | `#FBBF24` | `#F59E0B` | Caution / glancing / sluggish EAR |
| `status.critical` | `#B91C1C` | `#F87171` | `#EF4444` | Microsleep, prolonged off-road, high/critical alerts |

#### Typography Scale
- **Font Family**: Native system faces (`SF Pro` on iOS, `Roboto` on Android) via `Platform.select` with `fontVariant: ['tabular-nums']` on all timers, scores, EAR/angles, and counts.
- **Scale**:
  - `drive.hero`: `44–56pt` Bold (Safety state / countdown in Drive Mode)
  - `title.lg`: `28pt` Bold (Screen headers / Safety Score)
  - `title.md`: `20pt` Semibold (Section & modal headers)
  - `body`: `16pt` Regular / `15pt` Medium (Primary readable copy; respects Dynamic Type up to 200% on non-drive screens)
  - `caption`: `13pt` Medium (Minimum metadata size — **hard ban on `<12pt` text**)

#### Surfaces, Elevation & Motion Rules
- **Surfaces**: Clean `1px` hairline borders and flat tonal separation (`bg.canvas` vs `bg.surface`). Use `expo-glass-effect` *only* on native iOS floating toolbars/navigation chrome (`NativeTabs` / Drive Mode floating HUD pill) with an opaque/high-contrast fallback on Android and when Reduce Transparency is enabled.
- **Motion**: Meaningful state transitions only (sheet presentation, alert banner slide, Hold-to-End progress ring). Zero idle pulsing/bouncing/floating blobs. Full compliance with `AccessibilityInfo.isReduceMotionEnabled`.
- **Touch Targets**: Minimum `48×48pt` across all standard screens; minimum `56–64pt` height with `≥12pt` spacing in Drive Mode.

#### Copywriting Style Guide (Before → After)
| AI-Slop Copy (`web-app`) | Calm Precision Copy (`mobile-app`) |
|---|---|
| `Verifying Cockpit Authorization...` | `Signing in...` |
| `TELEMETRY SYNTHESIS • WEIGHTED MULTI-VECTOR ALGORITHM` | `Safety Score Breakdown` |
| `Edge NPU Latency: 14ms • 60 FPS SYNCHRONIZED` | `Monitoring Active` (or real `12 FPS • On-Device`) |
| `OPERATOR LOCK [EYE_STATE] • 468 PTS LOCKED` | `Face Detected` / `Center Your Face` |
| `Driver sensitivity parameters synchronized to vehicle terminal` | `Sensitivity settings saved` |
| `100% DOT COMPLIANT` | `Trip Score: 94/100 • 0 Critical Alerts` |

---

## 5. Strict Apple App Store & Google Play Store Compliance Matrix

| Store & Guideline | Policy Requirement | Concrete Mobile & Backend Implementation |
|---|---|---|
| **Apple 1.4.1 / Safety** | Apps assisting drivers must not create physical hazard or claim medical/autonomous authority. | Explicit safety disclaimer during onboarding & before first drive (*"Assistance tool only — does not prevent accidents or replace attentive driving"*); hands-free Drive Mode with large targets and voice/audio warnings. |
| **Apple 2.1 App Completeness** | Zero placeholder screens, broken buttons, or mock data; working review access. | Remove `/health`, `/models`, `/settings` mocks and fake simulation buttons; provide dedicated non-privileged demo driver & admin review accounts in App Review Notes (never hardcoded in UI). |
| **Apple 2.3.1 / 2.3.7 Accurate Metadata** | Screenshots, descriptions, and features must strictly match shipped behavior. | Do not claim weapon detection, automated emergency dispatch, or DOT certification unless truly implemented and verified. |
| **Apple 2.5.4 Background Execution** | Background modes (`audio`, `location`, `processing`) rejected if used merely to keep camera/app alive improperly. | Keep camera monitoring strictly **foreground-only**. If user backgrounds app or locks phone, immediately pause detection and fire an urgent local notification + chime instructing driver to reopen app. Only declare background location if opt-in GPS mileage tracking is enabled and disclosed. |
| **Apple 3.1.1 / 3.1.3(c) Business & Payments** | Consumer digital features unlocked in-app require Apple IAP; B2B/external provisioning is exempt only if the iOS app has **zero** external purchase/bank-transfer/receipt-upload UI or links. | **Aligned Architecture:** Free tier usage works out of the box. Mobile app displays current **Plan & Usage Quota Status only** (e.g., *"Free Tier"* or *"Fleet Pro Active"*). All paid plan upgrades, **PDF invoice generation, bank account details, payment-proof upload, "Mark as Paid", and Admin verification** reside strictly on the **Web Portal (`web-app`)** as external B2B provisioning—no payment gateway or in-app purchase triggers required. |
| **Apple 4.0 / 4.2 Design & Minimum Functionality** | Must feel native (not a wrapped website) with Safe Area, Dark Mode, Dynamic Type, and iPad/orientation handling. | Native Expo Router `NativeTabs`, `SafeAreaView`, full Light/Dark/OLED themes, Dynamic Type support, and tested Portrait + Landscape Drive Mode layouts. |
| **Apple 4.8 Sign in with Apple** | Mandatory if the app supports *any* third-party social login (e.g., Google, Facebook). | **Required for v1:** Because Google Sign-In is enabled alongside Email + Password, **Sign in with Apple (`expo-apple-authentication`)** is implemented with equal visual prominence on iOS. |
| **Apple 5.1.1(i)-(ii) Privacy, Permissions & Biometrics** | Honest `Info.plist` usage strings, pre-permission rationale, `PrivacyInfo.xcprivacy`, accurate Privacy Nutrition Labels, biometric facial data consent. | Request **only** `NSCameraUsageDescription` (*"Uses the front camera while Drive Mode is active to detect signs of drowsiness and distraction. Video is processed on-device and never recorded."*). **Omit `NSMicrophoneUsageDescription`** (web audio doesn't use mic!). Display explicit Biometric Privacy Consent before first camera capture; record consent timestamp/version via `POST /api/auth/consent`. |
| **Apple 5.1.1(v) Account Deletion** | Any app supporting account creation must allow permanent in-app account deletion. | Dedicated `Delete Account` screen in Driver & Admin Settings -> password re-auth confirmation -> calls `DELETE /api/auth/account` -> cascades deletion of user, sessions, alerts, telemetry, tokens, and logs out. |
| **Google Play Data Safety & Deletion** | Accurate Data Safety form + both **in-app** and **public web URL** account deletion flow. | Provide `DELETE /api/auth/account` in-app plus a public web deletion request page; declare exact telemetry/account data types in Play Console Data Safety. |
| **Google Play Prominent Disclosure** | Prominent in-app disclosure & affirmative consent before collecting/processing sensitive facial or location data. | Blocking consent modal before first Drive Mode camera start (and before optional GPS tracking) explaining what is analyzed, whether frames leave the device, and retention rules. |
| **Google Play Minimal Permissions & API 35+** | Target Android 15 (API 35+), edge-to-edge layout, 16KB native page alignment, minimal manifest permissions. | Request only `CAMERA`, `POST_NOTIFICATIONS` (API 33+), `WAKE_LOCK`, `VIBRATE` (and `ACCESS_FINE_LOCATION` only if GPS opted-in). Never request `RECORD_AUDIO` or `READ_EXTERNAL_STORAGE`. |

---

## 6. Information Architecture & Expo Router Screen Specification

### 6.1 Expo Router File Tree (`mobile-app/driver-safety/src/app/`)
```text
src/app/
├── _layout.tsx                     # Root AuthProvider, ThemeProvider, SafeArea, Splash, Deep Links
├── index.tsx                       # Auth gate redirect -> (onboarding) | (driver) | (admin)
├── (onboarding)/
│   ├── welcome.tsx                 # Value prop + Safety Assistance Disclaimer
│   └── permissions.tsx             # Camera, Audio/Notifications & Biometric Privacy Consent
├── (auth)/
│   ├── login.tsx                   # Email + Password sign-in (role auto-detected or selected)
│   ├── register.tsx                # Driver self-registration (Name, Email, Password, Vehicle ID)
│   └── forgot-password.tsx         # Real email reset token request + code verification
├── (driver)/
│   ├── _layout.tsx                 # Role guard (role === 'driver') + Push token registration
│   ├── (tabs)/
│   │   ├── _layout.tsx             # NativeTabs: Home | Drive | History | Settings
│   │   ├── index.tsx               # Calm Pre-Trip / Post-Trip Home (Score, 1 CTA, Today, Recent)
│   │   ├── drive.tsx               # Pre-Trip Setup Sheet + Fullscreen Automotive Drive Mode
│   │   ├── history.tsx             # Segmented: Trips | Alerts | Weekly Reports + Share Export
│   │   └── settings.tsx            # Presets, Audio/Voice/Haptics, Auto-Night, Profile & Account
│   ├── session/[id].tsx            # Trip Detail (score breakdown, timeline of trip alerts, share)
│   ├── alert/[id].tsx              # Alert Detail (sensor metadata, acknowledge action)
│   ├── profile.tsx                 # Edit Name, Vehicle ID, Phone, Change Password
│   └── delete-account.tsx          # Mandatory permanent account deletion flow
└── (admin)/
    ├── _layout.tsx                 # Role guard (role === 'admin') + Admin WS/Push subscription
    ├── (tabs)/
    │   ├── _layout.tsx             # NativeTabs: Overview | Live Fleet | Alerts | Manage
    │   ├── index.tsx               # Fleet Pulse KPIs + Priority Critical Queue + Quick Search
    │   ├── fleet.tsx               # Active Now | Completed sessions (merged monitoring + sessions)
    │   ├── alerts.tsx              # Filterable Alert Triage queue + Unread badge
    │   └── manage.tsx              # Hub: Driver Directory | Fleet Analytics | Admin Settings
    ├── driver/[id].tsx             # Wired Driver Detail (profile, call button, toggle active, trips)
    ├── enroll-driver.tsx           # Create Driver form (Name, Email, Phone, Vehicle)
    ├── session/[id].tsx            # Session Inspector + Stop Stuck Session control
    ├── alert/[id].tsx              # Triage Sheet: Mark Safe vs real Escalate (with note)
    ├── analytics.tsx               # 7d / 30d / 90d Fleet Trends + Native Share Export
    └── delete-account.tsx          # Mandatory permanent account deletion flow
```

### 6.2 Key Screen Functional Specifications

| Screen | Inputs / Controls | Backend APIs / Streams | Required States |
|---|---|---|---|
| `(onboarding)/permissions` | Consent checkboxes, OS Camera & Notification permission buttons | `POST /api/auth/consent` (after auth) | Granted / Denied with deep-link to OS Settings |
| `(auth)/login` | Email, Password, Show/Hide toggle, Forgot Password link, Sign Up link | `POST /api/auth/login` -> `expo-secure-store` | Idle, Submitting, Invalid Creds, Offline/Server Unreachable |
| `(driver)/(tabs)/index` | Pull-to-refresh, `"Start Drive"` CTA, tap trip/alert row | `GET /api/driver/dashboard` | Loading skeleton, Empty (first-time driver), Populated, Offline cached |
| `(driver)/(tabs)/drive` | Pre-trip vehicle edit, audio test, 3s calibration, Hold-to-End (1.5s), Pause, Mute, PiP toggle, Parked Telemetry sheet | `POST /api/sessions/start`, `stop`, `POST /api/sessions/{id}/telemetry`, `events/batch` (or WS) | Pre-Trip, Calibrating, Focused, Caution, Warning/Critical Alarm, Face Lost, Paused, Backgrounded, Offline Buffering |
| `(driver)/(tabs)/history` | Segment (`Trips \| Alerts \| Reports`), search, category/severity chips, pagination, Share CSV/PDF | `GET /api/driver/sessions`, `events`, `reports` | Loading, Empty per segment, Paginated list, Export generating |
| `(driver)/(tabs)/settings` | Sensitivity (`Strict \| Balanced \| Relaxed` + Advanced EAR/Yaw/Grace), Voice TTS toggle, Volume, Haptics, Auto-Night, Biometric Consent, Profile, Delete Account | `GET/PUT /api/driver/preferences`, `PATCH /api/driver/profile`, `POST /api/auth/logout` | Synced, Saving, Offline read-only warning |
| `(admin)/(tabs)/fleet` | Segment (`Active Now \| Completed`), search, pull-to-refresh, tap to inspect/stop | `GET /api/admin/sessions`, `sessions/active`, `WS /ws/dashboard/admin`, `POST /api/sessions/{id}/stop` | Live WS connected, WS reconnecting, Empty, Populated |
| `(admin)/(tabs)/alerts` | Search, Category/Severity/Unresolved chips, pagination, Share CSV | `GET /api/admin/alerts`, `WS /ws/dashboard/admin` | Loading, Unresolved empty ("All Clear"), Populated |
| `(admin)/alert/[id]` | View metadata & driver info, `Call Driver`, `Mark Safe`, `Escalate Incident` (note input) | `GET /api/alerts/{id}`, `PATCH /api/alerts/{id}/acknowledge`, `PATCH /api/alerts/{id}/escalate` | Pending triage, Resolved, Escalated |
| `(admin)/driver/[id]` | View driver stats & recent trips, `Call Driver`, `Activate / Suspend` switch | `GET /api/admin/drivers/{id}`, `PATCH /api/admin/drivers/{id}/status` | Loading, Active, Inactive/Suspended |

---

## 7. Backend Prerequisites & API Delta Specification

### 7.1 P0 Bug Fixes Required in Existing Backend
| Priority | File & Location | Required Fix |
|---|---|---|
| **P0** | `backend/app/api/routes/sessions.py:29-42, 89-90` | Allow `POST /api/sessions/{id}/stop` when `status` is `active`, `warning`, `critical`, or `paused`. Update `/start` deduplication to check `status in ("active", "warning", "critical")`. |
| **P0** | `backend/app/websocket/monitoring.py:46,58,483-508` | Validate JWT **before** `websocket.accept()` (or via immediate auth frame); reject missing/invalid tokens on `/ws/monitor/{id}`, `/ws/dashboard/driver/{id}`, and `/ws/dashboard/admin`; enforce role/ownership checks; prevent leaked socket references. |
| **P0** | `backend/app/api/routes/auth.py:166-170, 217` | Support multi-device sessions (`device_id`, `platform` columns on `refresh_tokens`) instead of revoking all user tokens on login. Fix naive vs aware `expires_at` comparison in SQLite. Normalize email `.lower().strip()` on register & login. |
| **P0** | `backend/app/core/config.py:20,61`, `security.py:38,129` | Require `JWT_SECRET` from env in non-dev environments; reject tokens missing `exp`; upgrade password hashing (`argon2`/`bcrypt` or 600k PBKDF2 iterations). |
| **P0** | `backend/app/ai/face_detection/processor.py:304-327`, `monitoring.py:119,244-274`, `drowsiness/detector.py:124` | Remove silent `_simulated_result()` fake healthy output; offload OpenCV/MediaPipe to `asyncio.to_thread`; fix microsleep DB alert escalation; remove alert priority masking; gate `simulate_scenario` behind dev-only config. |
| **P1** | `backend/app/api/routes/admin.py:224,272,342`, `driver.py:229,453` | Persist `phone` column on `users`; order `admin/drivers/{id}` recent sessions descending; replace N+1 dashboard queries and unbounded telemetry loads with SQL aggregates. |

### 7.2 New Endpoints Required for Mobile & Store Compliance
| Priority | Endpoint | Purpose |
|---|---|---|
| **P0** | `DELETE /api/auth/account` | Mandatory App Store (5.1.1(v)) & Play Store permanent account + cascading data deletion (with password / OAuth re-auth confirmation). |
| **P0** | `POST /api/auth/oauth/google`, `POST /api/auth/oauth/apple` | Verify Google ID token & Apple identity token (including relay emails & `sub` identifier) and issue JWT + refresh token pair. |
| **P0** | `POST /api/auth/forgot-password`, `reset-password`, `change-password` | Replace fake web Forgot Password modal with real token/OTP email reset & authenticated password change. |
| **P0** | `POST /api/auth/consent` | Record explicit biometric/privacy policy acceptance (`policy_version`, `accepted_at`, `consent_type`). |
| **P0** | `POST /api/sessions/{id}/telemetry`, `POST /api/sessions/{id}/events/batch` | Ingest ~1 Hz on-device telemetry, opt-in GPS trip distance (`miles_monitored`), and offline-queued sessions/alerts with idempotency keys. |
| **P1** | `GET /api/billing/status` + Web-Only Invoice Endpoints (`POST /api/billing/invoices`, `POST /api/billing/invoices/{id}/proof`, `PATCH /api/admin/billing/invoices/{id}/verify`) | Mobile reads read-only plan/free-quota status (`GET /api/billing/status`). Web Portal (`web-app`) handles downloadable invoices with bank details, customer payment-proof upload/"Mark as Paid", and Admin verification/plan activation. |
| **P1** | `GET /api/driver/preferences`, `PUT /api/driver/preferences` | Persist sensitivity preset, EAR/Yaw/Grace thresholds, audio/TTS/haptic flags, and auto-night mode. |
| **P1** | `PATCH /api/driver/profile` | Allow drivers to update `name`, `vehicle_id`, `phone`, and avatar. |
| **P1** | `POST /api/devices/push-token`, `DELETE /api/devices/push-token` | Register/unregister APNs/FCM tokens for Admin critical incident pushes and driver session-paused reminders. |
| **P1** | `PATCH /api/alerts/{id}/escalate` | Persist escalation status, dispatcher `note` (currently discarded in `alerts.py:128`), and trigger escalation notification. |
| **P1** | `GET /health` (real probe) & `GET /api/config/mobile` | Real DB/service readiness check + minimum supported mobile app version & maintenance banner check. |
| **P2** | `GET /api/auth/export-data` | Full JSON/CSV personal data export (GDPR Art. 20). |

---

## 8. Non-Functional Requirements (NFRs)

1. **Inference Performance & Thermal Management**:
   - On-device pipeline must sustain `10–15 FPS` with `< 35 ms` frame processing time on mid-tier hardware (iPhone 12 / Snapdragon 7-series equivalent).
   - Monitor OS thermal state (`serious` / `critical`); automatically step down capture rate (e.g., 15 -> 8 FPS) and offer Audio-Only low-power screen dim mode to prevent windshield overheating.
2. **Audio & Alert Latency**:
   - Trigger-to-sound latency `< 250 ms` locally.
   - Audio session configured so critical safety alerts override the iOS hardware silent switch (`playsInSilentModeIOS: true`), duck background music/navigation audio, and include a short Bluetooth wake-up chime before voice/tone playback.
   - Guaranteed cleanup of all timers, camera streams, and audio loops on Drive Mode exit or unmount.
3. **Offline Reliability & Data Efficiency**:
   - Under on-device architecture, cellular upload stays `< 2 KB/s` (`< 7 MB/hr`).
   - Drowsiness/distraction detection and local alarms remain **100% operational in cellular dead zones / tunnels**; unsent sessions and alerts queue in local SQLite/storage and sync automatically on reconnect.
4. **Security & Privacy**:
   - Access and refresh tokens stored exclusively in `expo-secure-store` (Hardware Keychain / Keystore).
   - Single-flight token refresh mutex prevents parallel refresh races.
   - Zero raw camera frames saved to disk or transmitted externally during normal drowsiness/distraction monitoring.
   - All API and WebSocket traffic over HTTPS/WSS (TLS 1.2/1.3). No PII or tokens in logs or crash reports.
5. **Accessibility**:
   - WCAG 2.1 AA minimum across standard screens, AAA contrast (`≥ 7:1`) in Drive Mode.
   - Full VoiceOver (iOS) and TalkBack (Android) labels, Dynamic Type scaling on non-drive screens, and Reduce Motion respect.

---

## 9. Locked Decisions Register (Stakeholder Alignment Sign-Off)

All 12 architectural, UX, business, and store-compliance decisions were aligned across 3 review rounds on December 5, 2026:

| # | Decision Topic | Locked Resolution | Notes / Store Guardrail |
|---|---|---|---|
| **1** | **AI Detection Architecture** | **Dual Env-Switchable Strategy** (`EXPO_PUBLIC_INFERENCE_MODE=on_device \| server \| auto`): default **on-device** (MediaPipe + VisionCamera) with JSON sync, plus switchable **server-side** WS JPEG mode. | Production store default must remain `on_device` to protect cellular bandwidth, battery, and offline safety. |
| **2** | **App Packaging & Personas** | **Single unified app** routing to Driver or Admin `NativeTabs` based on signed-in role. | Matches `web-app`; clean role isolation in Expo Router `(driver)` and `(admin)` groups. |
| **3 & 5** | **Auth & Store-Compliant Billing** | **Auth:** Email/Password + Google Sign-In + Sign in with Apple (`expo-apple-authentication`). **Billing:** Free tier + read-only Plan/Quota status in mobile app; **invoice download, bank transfer details, payment-proof upload, "Mark Paid", and Admin verification live on Web Portal (`web-app`) only** (zero payment gateway). | Keeps iOS/Android apps 100% compliant with Apple 3.1.1, Apple 4.8, and Google Play Payments Policy. |
| **4** | **Weapon Detection & GPS Mileage** | **Defer Weapon Detection to Phase 2** (hidden from v1 UI/store listings); add **optional opt-in GPS mileage tracking** during Drive Mode. | Avoids Apple 2.1/2.3 rejection for stubbed AI and populates real `miles_monitored`. |
| **6** | **Drive Mode Orientation & Preview** | Support **both Portrait & Landscape** mounts + collapsible PiP mirrored front camera + optional Audio-Only dim mode. | Tested safe areas and `expo-keep-awake` across both orientations. |
| **7** | **Audio & Intervention Style** | *(Recommended default adopted)* Tonal chimes + short spoken voice prompts + `expo-haptics`, overriding iOS silent switch & ducking music/Nav (voice prompt toggleable in Settings). | Includes short Bluetooth audio wake preamble to prevent clipped alert starts. |
| **8** | **Thresholds & Backgrounding** | *(Recommended default adopted)* Admin sets fleet safety bounds, Driver selects Presets (`Strict`/`Balanced`/`Relaxed` + Advanced); backgrounding immediately pauses camera & sends urgent local notification + chime. | Complies with Apple 2.5.4 foreground-only camera policy. |
| **9** | **Admin Alerts & Push** | **APNs / FCM Push Notifications** for Critical Admin Alerts + live `/ws/dashboard/admin` updates when app is open. | Requires `POST/DELETE /api/devices/push-token` in backend Phase 2. |
| **10** | **Visual Branding & Theme** | **"Calm Precision" Automotive Light/Dark palette** following OS theme, with automatic true-black OLED Night Drive Mode at dusk/in-vehicle. | Zero claymorphism, zero neon blobs, zero fake telemetry, no `<12pt` text. |
| **11** | **Offline Drive Policy** | **Allow starting & running trips offline** (authenticated local SQLite queue) and auto-sync sessions, telemetry, and alerts when connectivity returns. | Requires idempotent client UUIDs/sync keys in backend batch ingestion. |
| **12** | **Implementation Sequencing** | **Build Mobile App First** against clean service/sync adapters, while keeping all required backend updates documented in `Section 7` for the subsequent backend phase. | Enables immediate mobile UI/on-device AI iteration without blocking on backend sprints. |

---

## 10. Verification & Acceptance Criteria (SRS Exit Gates)

Before moving from SRS v1.0 to PRD/Implementation (`/to-prd` → `/to-issues` → `/implement`):
1. All 12 decisions in `Section 9` are locked (completed; items 7 & 8 defaulted to Recommended and available for override if needed).
2. Mobile service layer cleanly abstracts auth, sessions, telemetry/inference transport (`on_device` vs `server`), offline SQLite queue, and plan/quota status so mobile builds run end-to-end ahead of Phase 2 backend updates.
3. Every P0/P1 backend item in `Section 7` (plus Google/Apple OAuth verification and Web Portal invoice/bank-transfer verification endpoints) is queued for the backend phase prior to production store submission.
4. App Store & Google Play compliance artifacts (Privacy Nutrition labels, `Info.plist` permission copy, Biometric consent text, Account Deletion UX, and Web-only billing boundary) are preserved throughout implementation.
5. No unverified or mock-only features from `web-app` (`/admin/health`, `/admin/models`, `/admin/settings`, fake `Simulate Event` production buttons, stubbed weapon detection) are included in the v1 mobile release.
