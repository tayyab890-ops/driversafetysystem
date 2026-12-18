# Weapon YOLO weights — source of truth

**File used by DriveGuard:** `weapon_yolov8n.pt`  
**Also kept:** `weights/best.pt` (same checkpoint from Hugging Face download)

## Model

- **Repo:** [Subh775/Threat-Detection-YOLOv8n](https://huggingface.co/Subh775/Threat-Detection-YOLOv8n)
- **Architecture:** YOLOv8n (~3M params), imgsz 640
- **Classes:** `Gun`, `explosion`, `grenade`, `knife`
- **Published metrics (model card):** ~81% mAP@50 validation; Gun test mAP@50 ~93%

## Why this one

- Dedicated gun/knife threat model (not COCO)
- Nano size so it can run with MediaPipe + phone YOLO
- Documented metrics (transparent accuracy limits)
- Real inference only — DriveGuard does **not** simulate weapon alerts

## Honesty

Cabin lighting, angle, and occlusion will miss some cases and can false-positive. Every hit is an **unconfirmed candidate** (`requiresVerification: true`).
