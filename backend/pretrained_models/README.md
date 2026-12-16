# Pretrained AI Model Checkpoints

This directory is designated for pretrained computer vision model weights (e.g. YOLO, MobileNet, or custom threat detection models).

Binary weight checkpoints (`.pt`, `.onnx`, `.tflite`, `.weights`, `.bin`) are excluded from Git version control via `.gitignore`.

## Phone detection (Order 1)

- Preferred file: `yolov8n.pt` (COCO; used for **cell phone** class only)
- If missing, Ultralytics auto-downloads `yolov8n.pt` on first run
- Optional override: `phone_yolov8n.pt`

## Weapon detection (Order 2)

- Drop gun/knife YOLO `.pt` or `.onnx` here when available
- See `docs/AI_WEAPON_DETECTION.md`
