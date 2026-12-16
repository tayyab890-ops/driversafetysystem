# AI Module 2 — Weapon / Threat Detection (Order 2)

**Status:** Spec ready · Shell exists · Real weights not wired  
**Owners:** You (weights or “simulate only”) · Agent (finish ThreatDetector + pipeline)  
**Depends on:** Order 1 phone work can ship first; weapon stays a **separate** module  
**Existing shell:** `backend/app/ai/threat_detection/detector.py`

---

## 1. Goal

Finish the existing threat pipeline so cabin frames can raise a **weapon candidate** alert with `requiresVerification: true` — either from real YOLO/ONNX weights, or keep honest **simulation** for committee dispatch demos if weights are missing.

Demo story: weapon-class object in cabin (or sim trigger) → critical candidate → human verify, not silent fake “random” detections.

---

## 2. What already exists

| Piece | Path | Current behavior |
|-------|------|------------------|
| ThreatDetector | `backend/app/ai/threat_detection/detector.py` | Looks for `.onnx`/`.pt` in `backend/pretrained_models/`; usually `available: false` |
| Simulation | same + `ENABLE_DEV_SIMULATION` | `simulate_scenario == "weapon_alert"` returns test detection |
| Orchestration | `backend/app/websocket/monitoring.py` | Already calls threat detector and sends threat fields on WS |
| Weights folder | `backend/pretrained_models/` | Documented; binaries gitignored |

Do **not** merge this into MediaPipe or the phone YOLO module.

---

## 3. Approach (agreed)

1. Keep **ThreatDetector** as the single weapon entry point.  
2. Prefer a **small YOLO gun/knife** (`.pt` via Ultralytics) or public weapon YOLO exported to **ONNX**.  
3. Rule: confidence ≥ ~**0.6** for **N consecutive frames** → alert with `requiresVerification: true`.  
4. If no weights by demo day: keep simulation path; never invent random detections.

---

## 4. What YOU need to provide

### 4.1 Decisions

| # | Decision | Your answer | Default |
|---|----------|-------------|---------|
| W1 | Demo mode for committee | ☐ real weights ☐ simulation only ☐ both | **both** (real if file present, else sim) |
| W2 | Confidence threshold | ____ | **0.60** |
| W3 | Frames / time before alert | ____ | **~0.8–1.0 s** sustained |
| W4 | Classes to treat as threat | ____ | `gun`, `handgun`, `knife`, `weapon` (map to model labels) |
| W5 | Auto-download a public weapon model? | ☐ yes (link) ☐ no, I’ll drop file | **no auto** unless you approve a specific model link |

### 4.2 Assets / from where

| What | From where | Where to put it |
|------|------------|-----------------|
| Weapon model weights | Hugging Face / GitHub / your training export | `backend/pretrained_models/` e.g. `weapon_yolo.pt` or `weapon.onnx` |
| Class name list | README of that model, or you write it here | Paste under “Your model notes” below |
| Sim-only OK? | Your call for FYP demo | If yes, agent focuses on UI/dispatch verify flow |

**Your model notes (fill when you have a file):**

```text
Filename:
Format: .pt / .onnx
Classes:
Input size:
Source URL:
```

### 4.3 What you do **not** need to provide

- MediaPipe changes for weapons  
- Phone YOLO shared weights  
- “Aftermath crash” vision (that is Order 3 / sensors)

---

## 5. What the AGENT will implement

| Area | Work |
|------|------|
| `ThreatDetector` | Real inference path for Ultralytics `.pt` and/or proper ONNX post-process (current ONNX load is incomplete) |
| Temporal filter | Require N frames / duration above threshold before alert |
| Capability status | Honest `available: true/false`, `modelInfo`, no fake random hits |
| `monitoring.py` | Keep existing threat WS fields; tighten alert persistence if needed |
| Mobile / dashboard | Surface `requiresVerification` + critical severity (if not already) |
| Simulation | Keep `weapon_alert` scenario for demos without weights |

### Planned alert shape (already close)

```text
threat: {
  detected: bool,
  objectClass: string | null,
  confidence: float,
  requiresVerification: true,
  boundingBox: {...} | null,
  status: "CABIN CLEAR" | "UNCONFIRMED WEAPON CANDIDATE" | ...,
  available: bool,
  isSimulation: bool
}
```

---

## 6. Out of scope (prototype)

- Firearm forensics / legal certainty (always verify)  
- Mega multi-task model with phone  
- Training a new weapon dataset from scratch in this chat (unless you explicitly ask)

---

## 7. Testing checklist

### Without weights

- [ ] App reports threat `available: false`, cabin clear, no random alerts  
- [ ] Dev simulation `weapon_alert` → candidate alert + `isSimulation: true` + verify flag  

### With weights (when you drop a file)

- [ ] Backend logs model loaded + `available: true`  
- [ ] Clear cabin → no detection  
- [ ] Printout / image of weapon class in view → detection after threshold  
- [ ] Confidence below threshold → no alert  
- [ ] Phone YOLO and MediaPipe still run (no crash / huge FPS collapse)

### Regression

- [ ] Phone module (Order 1) still works  
- [ ] Drowsiness / distraction unchanged  

---

## 8. Ready to build?

**You:** Choose W1 (real / sim / both) and, if real, drop weights into `backend/pretrained_models/` + fill “Your model notes”.  
**Agent:** Starts Order 2 after Order 1 phone is stable (or earlier if you prioritize).

**Quick reply template:**

```text
Weapon: simulation for demo for now
OR
Weapon: both — I dropped weapon_yolo.pt in pretrained_models, classes: handgun,knife
```
