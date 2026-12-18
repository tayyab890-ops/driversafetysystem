# DriveGuard AI

DriveGuard AI is an in-vehicle driver safety and fleet operations domain that detects driver fatigue and distraction in real time, intervenes with audio and haptic warnings, and gives fleet managers tools to triage safety events and oversee active drivers.

## Language

### Driving & Telemetry

**Trip**:
A single monitored driving journey from start to completion, tracked independently across Lifecycle State (`active`, `paused`, `completed`) and Safety State (`normal`, `caution`, `warning`, `critical`).
_Avoid_: Session, Drive, Run

**Drive Mode**:
The low-glare, hands-free in-vehicle operating state active while a Trip is underway.
_Avoid_: Cockpit, Monitor Screen

**Safety Score**:
A 0–100 composite measure of attentive driving computed from alertness, forward road focus, and safety events over a Trip or time period.
_Avoid_: Safety Index, Safety Rating

**Mileage**:
Actual distance traveled during a Trip when opt-in location tracking is enabled.
_Avoid_: Distance Estimate

### Safety Detection & Intervention

**Safety Alert**:
A recorded driving hazard (drowsiness, microsleep, distraction, or face-absent) carrying severity, timestamp, sensor context, Driver Acknowledgement, and Admin Triage Status.
_Avoid_: Event, Flag, Violation, Incident

**Driver Acknowledgement**:
Confirmation by a Driver that they noticed a Safety Alert; distinct from fleet administrative triage.
_Avoid_: Resolution, Dismissal

**Admin Triage Status**:
The operational disposition of a Safety Alert by a Fleet Admin (`pending`, `cleared`, or `escalated` with a triage note).
_Avoid_: Acknowledged, Audit Status

**Sensitivity Preset**:
A Driver-selected detection sensitivity profile (`strict`, `balanced`, `relaxed`, or bounded custom thresholds) controlling alert timing.
_Avoid_: Sliders, Config

**Fleet Policy Bounds**:
Minimum and maximum time-duration and angle limits set by a Fleet Admin that constrain Driver Sensitivity Presets.
_Avoid_: Global Thresholds, Admin Rules

**Calibration**:
The brief baseline measurement of a Driver's neutral eye openness and forward head posture at Trip start.
_Avoid_: Lock, Initialization

### Identity, Roles & Privacy

**Account**:
A registered identity in DriveGuard AI assigned a single Role (`driver` or `admin`).
_Avoid_: User, Profile, Member

**Driver**:
An Account holder who runs Trips in Drive Mode and reviews their personal safety history and reports.
_Avoid_: Operator, Pilot

**Fleet Admin**:
An Account holder who oversees active Trips, triages Safety Alerts, manages Drivers, and reviews fleet analytics.
_Avoid_: Supervisor, Dispatcher, Manager

**Device Session**:
An authenticated sign-in on a specific device; one Account may maintain concurrent Device Sessions across web and mobile.
_Avoid_: Login, Token

**Consent Record**:
A versioned, timestamped record of an Account holder's affirmative consent to privacy terms or facial safety analysis.
_Avoid_: Agreement, Disclaimer Flag

### Plan & External Provisioning

**Plan Entitlement**:
An Account's read-only access tier (`free` or `pro`) and remaining free usage quota visible inside the mobile experience.
_Avoid_: Billing Status, Subscription, Invoice

**Invoice**:
A downloadable billing document with bank-transfer details issued exclusively through the Web Portal for external fleet or plan provisioning.
_Avoid_: Bill, Receipt

**Payment Proof**:
Customer-submitted transfer evidence uploaded exclusively through the Web Portal for Fleet Admin verification and plan activation.
_Avoid_: Transaction Upload, Receipt
