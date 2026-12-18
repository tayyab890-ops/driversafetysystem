# AI Module 2 — Weapon / Threat Detection (Order 2)

**Status:** Implemented · Real weights only · Mobile + Superadmin wired  
**Owners:** You (live demo with print/prop) · Agent (ThreatDetector + UI)  
**Existing module:** `backend/app/ai/threat_detection/detector.py`

---

## Locked decisions (defaults)

| # | Choice |
|---|--------|
| W1 | **Real weights only** — no weapon simulation |
| W2 | Confidence ≥ **0.60** |
| W3 | Sustained ~**0.9 s** or **8 frames** |
| W4 | Classes: Gun, knife, grenade, explosion |
| W5 | [Subh775/Threat-Detection-YOLOv8n](https://huggingface.co/Subh775/Threat-Detection-YOLOv8n) → `weapon_yolov8n.pt` |

---

## Model

| Field | Value |
|-------|--------|
| Filename | `backend/pretrained_models/weapon_yolov8n.pt` |
| Format | `.pt` (Ultralytics YOLOv8n) |
| Classes | `Gun`, `explosion`, `grenade`, `knife` |
| Source | https://huggingface.co/Subh775/Threat-Detection-YOLOv8n |
| Notes | Always `requiresVerification: true`. Provenance: `backend/pretrained_models/WEAPON_MODEL_SOURCE.md` |

---

## What was built

| Area | Change |
|------|--------|
| ThreatDetector | Real Ultralytics inference + temporal gate; simulation removed |
| monitoring.py | Real analyze; weapon alerts; WS `alert_created` includes `objectClass` |
| Web monitor | No simulate threat; badge shows real conf / offline honesty |
| Superadmin AI Engine | Weapon card, thresholds, Live Test, info tips |
| Mobile server stream | `ServerWsFrameAdapter` forwards phone/weapon `alert_created` / clears |
| Mobile InferenceEngine | Respects `weaponDetectionEnabled` / `phoneDetectionEnabled` |
| Mobile driver history | Filters: Phone, Weapon |
| Mobile alert detail | Weapon verification copy; phone object copy |
| Mobile admin triage | Category + verification guidance |

---

## Testing checklist

### Backend / Live Test

- [ ] Superadmin → AI Engine → weapon **real weights loaded**
- [ ] Live Test: clear cabin → CABIN CLEAR
- [ ] Live Test: printed gun/knife ~1s → candidate + verify
- [ ] Confidence below 0.60 → no alert

### Mobile (server inference mode)

- [ ] Start Drive Mode with server stream
- [ ] Weapon candidate → voice/haptic + history category **weapon**
- [ ] Alert detail shows “Human verification required”
- [ ] Fleet admin triage shows weapon candidate guidance
- [ ] Phone YOLO still works independently

### Regression

- [ ] Drowsiness / distraction unchanged
- [ ] No fake weapon simulation controls

---

## Out of scope

- Forensic certainty (always human verify)
- On-device weapon YOLO in Expo Go (server stream only)
- Mega-model with phone
