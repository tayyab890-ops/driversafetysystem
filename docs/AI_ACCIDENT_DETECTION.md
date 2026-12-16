# AI Module 3 — Accident / Collision Detection (Order 3)

**Status:** Spec ready · Implementation not started  
**Owners:** You (demo style + permissions) · Agent (RN sensors + API critical alert)  
**Domain:** Phone **IMU + GPS** — not cabin MediaPipe / YOLO vision  
**Priority:** After phone (Order 1) and weapon (Order 2)

---

## 1. Goal

Detect a **possible collision** from the driver’s phone sensors and send a **critical / emergency** event into the FastAPI alert flow.

Demo story: hard shake + sudden speed drop (or one-tap simulate) → `POSSIBLE COLLISION` on driver UI + backend/dashboard emergency path.

Skip cabin “crash aftermath” computer vision for the prototype.

---

## 2. Why this is separate

| Module | Input | Stack |
|--------|--------|--------|
| Phone (Order 1) | Camera frames | YOLO on FastAPI |
| Weapon (Order 2) | Camera frames | ThreatDetector YOLO/ONNX |
| Accident (Order 3) | Accelerometer, gyro, GPS | React Native → API |

Do **not** force one vision model to do accident detection.

---

## 3. Approach (agreed)

Combine simple rules on-device (during an active drive session):

1. **Accelerometer:** hard-g spike (sudden impact)  
2. **GPS:** sudden speed drop (if location permission + tracking on)  
3. **Gyro / orientation:** large flip / tumble (optional assist)

If combined rule fires → emit `POSSIBLE_COLLISION` (or similar) to FastAPI critical alert / emergency flow.

Optional for committee: **Simulate crash** button so you do not need a real impact.

---

## 4. What YOU need to provide

### 4.1 Decisions

| # | Decision | Your answer | Default |
|---|----------|-------------|---------|
| A1 | Demo style | ☐ real sensors only ☐ simulate button ☐ both | **both** (rules + Simulate crash) |
| A2 | Who receives critical alert? | ☐ driver only ☐ fleet/dashboard ☐ both | **both** |
| A3 | Hard-g threshold (rough) | ____ g | **~2.5–4.0 g** spike (tune on your phone) |
| A4 | Speed drop rule | ____ | e.g. **drop ≥ 20–30 km/h within ~2–3 s** when GPS active |
| A5 | Require GPS for alert? | ☐ yes ☐ no (accel alone OK for demo) | **accel alone OK for demo**; GPS strengthens confidence |
| A6 | Location permission copy | approve UX text? | Use existing drive-screen GPS opt-in if possible |
| A7 | Emergency extras | ☐ email ☐ SMS ☐ none beyond in-app | Reuse existing critical email if already wired |

### 4.2 From where (permissions / packages)

| What | From where | Notes |
|------|------------|--------|
| Accelerometer / gyro | Expo / React Native sensors (agent picks package matching your RN app) | Needs physical device for real test; emulator limited |
| GPS | Existing drive GPS mileage opt-in in `mobile-app/driver-safety` | Prefer reuse; don’t invent a second permission flow if avoidable |
| Backend critical path | Existing `send_critical_alert_email` / alert models | Agent reuses where possible |
| Test device | Your Android/iOS phone | Mount as in normal drive demo |

### 4.3 What you do **not** need to provide

- Crash video dataset  
- YOLO “wrecked cabin” model  
- Car OBD / CAN bus  

---

## 5. What the AGENT will implement

| Area | Planned work |
|------|----------------|
| RN sensor watcher | Start/stop with drive session; sample accel (± gyro) |
| Rule engine (on device) | Spike + optional GPS speed drop + cooldown so one crash ≠ spam |
| Simulate button | Dev/demo control → same event payload as real rule |
| API | POST or WS event e.g. `POSSIBLE_COLLISION` with severity `critical` |
| Persistence | Store as `SafetyAlert` (or equivalent) like other critical alerts |
| UI | Driver banner / emergency state; fleet/dashboard if hooks exist |
| Docs | Update this file Status when done |

### Planned event payload (draft)

```text
accident: {
  detected: true,
  type: "POSSIBLE_COLLISION",
  severity: "critical",
  confidence: "low" | "medium" | "high",  // e.g. accel-only vs accel+GPS
  gForce: number | null,
  speedBefore: number | null,
  speedAfter: number | null,
  isSimulation: bool,
  timestamp: ISO string,
  location: { lat, lng } | null
}
```

Exact names will match existing API/alert conventions.

---

## 6. Out of scope (prototype)

- Vision-based crash aftermath  
- Automatic emergency services call (unless you explicitly add later)  
- Insurance / legal claim automation  
- Perfect false-positive elimination on every phone model  

---

## 7. Testing checklist

### Simulate path (committee-safe)

- [ ] Start drive session  
- [ ] Tap **Simulate crash** → `POSSIBLE_COLLISION` on UI  
- [ ] Backend stores critical alert  
- [ ] Dashboard/email (if enabled) receives critical event  
- [ ] Cooldown: second tap within N seconds does not flood  

### Real sensors (device)

- [ ] Grant motion (+ location if testing GPS rule)  
- [ ] Hard shake / drop-cushioned phone on soft surface → may trigger (tune threshold)  
- [ ] Normal driving vibration → should **not** spam alerts  
- [ ] With GPS on: sudden fake speed drop in test harness or controlled stop strengthens confidence  

### Regression

- [ ] Phone YOLO + MediaPipe still work during drive  
- [ ] Weapon sim/real still works  
- [ ] Opting out of GPS does not crash the accident module  

---

## 8. Ready to build?

**You:** Answer A1–A2 at minimum (`both` demos + who gets the alert).  
**Agent:** Implements Order 3 after phone and weapon are in a demo-ready state (or when you prioritize sensors).

**Quick reply template:**

```text
Accident: both simulate + sensors; alert driver + dashboard; accel alone OK for demo
```

---

## Related docs

- Order 1: `docs/AI_PHONE_DETECTION.md`  
- Order 2: `docs/AI_WEAPON_DETECTION.md`  
- Existing AI handoff context: keep MediaPipe for face; do not use HF ViT as primary live stack  
