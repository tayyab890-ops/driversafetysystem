# AI Module 1 — Phone Detection (Order 1 · Highest Priority)

**Status:** Implemented (defaults) · Ready for live webcam test  
**Owners:** You (demo / testing) · Agent (code + wiring)  
**Depends on:** Existing MediaPipe face mesh + distraction detector (keep both)  
**Does NOT replace:** Drowsiness / yawn / head-pose distraction

**Locked decisions (from “use all defaults”):**

| # | Choice |
|---|--------|
| D1 | YOLOv8n |
| D2 | COCO `cell phone` class |
| D3 | 1.0 s min visible |
| D4 | Confidence ≥ 0.45 |
| D5 | Head-down alone never = phone alert |
| D6 | Labels: `PHONE_DETECTED`, `ON_CALL`, `TEXTING` |
| D7 | Distraction head-down renamed to `LOOKING DOWN` |

---

## 1. Goal

Detect a **real phone object** in the cabin camera feed so we catch phone use even when the driver faces forward (previous bug: only “looking down” was labeled as phone).

Demo story: driver holds phone while looking at road → system shows **PHONE DETECTED** / **ON CALL** / **TEXTING**, not a fake “focused” score.

---

## 2. What was built

| Piece | Path |
|-------|------|
| Phone detector | `backend/app/ai/phone_detection/detector.py` |
| WS orchestration | `backend/app/websocket/monitoring.py` (`phone` metrics + `category: phone` alerts) |
| Distraction cleanup | `backend/app/ai/distraction/detector.py` → `LOOKING DOWN` |
| Dependency | `backend/requirements.txt` → `ultralytics>=8.3.0` |
| Web types / overlay | `web-app/types/safety.ts`, `WebcamPreview.tsx`, monitor page |
| Mobile alert mapping | `AlertCategory` includes `phone`; voice prompt added |

### WS payload

```text
phone: {
  detected: bool,
  status: "CLEAR" | "PHONE_DETECTED" | "ON_CALL" | "TEXTING",
  confidence: float,
  boundingBox: { x, y, width, height } | null,
  durationMs: number,
  combinedWithHeadDown: bool,
  severity: string,
  available: bool,
  modelInfo: string | null
}
```

### Rules (coded)

| Condition | Result |
|-----------|--------|
| Phone box ≥ 0.45 for ≥ 1.0s near face/ear | `ON_CALL` (high) |
| Phone box ≥ 0.45 for ≥ 1.0s lower frame | `TEXTING` (high) |
| Phone box ≥ 0.45 for ≥ 1.0s elsewhere | `PHONE_DETECTED` (medium) |
| Head-down only | Distraction `LOOKING DOWN` only — **not** phone |

Weights: auto-download `yolov8n.pt` on first run, or drop into `backend/pretrained_models/yolov8n.pt`.

---

## 3. What YOU still need to do (testing)

1. Install backend deps if needed: `pip install -r backend/requirements.txt` (first YOLO run downloads ~6MB weights).  
2. Start FastAPI + open driver monitor (webcam).  
3. Run the checklist below and note FPS on your machine.

Optional: put short test clips under `docs/test_assets/phone/`.

---

## 4. What the AGENT already did

- [x] New `PhoneDetector` (YOLOv8n COCO cell phone)  
- [x] Temporal gate 1.0s + region labels  
- [x] Wire into monitoring WS + DB alerts (`category: phone`)  
- [x] Rename fake phone distraction label → `LOOKING DOWN`  
- [x] Add `ultralytics` dependency  
- [x] Web overlay for phone box + monitor UI handling  
- [x] Mobile category/voice mapping for `phone`  
- [x] Update unit tests for distraction rename  

**Not in this cut (follow-up):** dedicated RN drive-screen phone banner polish; RN call/audio activity bonus.

---

## 5. Testing checklist

### Backend / webcam

- [ ] Start FastAPI + existing monitoring WS  
- [ ] No phone in frame → phone status CLEAR, no phone alert  
- [ ] Hold phone facing camera ~2s → `PHONE_DETECTED` (or TEXTING/ON_CALL)  
- [ ] Phone to ear, face forward → `ON_CALL` (or PHONE_DETECTED if region soft)  
- [ ] Face forward, phone in hand, **not** looking down → still detects phone (fixes the bug)  
- [ ] Look down **without** phone → `LOOKING DOWN` distraction only — **not** phone object  
- [ ] FPS still usable with MediaPipe + YOLO together (note FPS here: ____)

### Mobile / UI

- [ ] Alert appears with category `phone`  
- [ ] Alert clears when phone leaves frame  
- [ ] Dashboard/WS shows `phone` fields  

### Regression

- [ ] Drowsiness / yawn still work  
- [ ] Head look-aside still works  
- [ ] Weapon simulation path still works  

---

## 6. Out of scope (prototype)

- Fine-tuning YOLO on cabin-only phones  
- Replacing MediaPipe with HF ViT  
- One mega-model for phone + weapon + accident  
- On-device YOLO in React Native (server-frame path first)
