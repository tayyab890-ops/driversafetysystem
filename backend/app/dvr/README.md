# DriverGuard AI — DVR Connection Module (`backend/app/dvr/`)

Isolated Hikvision DVR management and live RTSP + FFmpeg camera viewing module for the **Superadmin Control Plane** (`/superadmin/dvr`).
This module is **not** connected to any AI detection model or mobile app feature.

## Security
- Strictly protected by `require_superadmin` (JWT `kind="superadmin"`, active `super_admins` row). Tenant tokens are rejected with `403`.
- Passwords are encrypted at rest using Encrypt-then-MAC (`enc:v1$...`) via `crypto.py`. Set `DVR_CREDENTIAL_KEY` in `backend/.env` in production (otherwise derived from `JWT_SECRET`).
- Passwords and full RTSP URLs are never returned in API responses, written to logs, or exposed in frontend error messages.

## FFmpeg / `ffmpeg-static` Resolution Order
1. `FFMPEG_PATH` environment variable
2. `ffmpeg` on system `PATH`
3. `FFMPEG_STATIC_PATH` environment variable
4. `node_modules/ffmpeg-static/`, `web-app/node_modules/ffmpeg-static/`, `backend/bin/`, `backend/app/dvr/bin/`

## API Endpoints (`/api/dvr`, Superadmin only)
- `GET /api/dvr/health`
- `GET /api/dvr/devices`
- `POST /api/dvr/devices`
- `GET /api/dvr/devices/{id}`
- `PUT /api/dvr/devices/{id}`
- `DELETE /api/dvr/devices/{id}`
- `POST /api/dvr/devices/{id}/connect`
- `POST /api/dvr/devices/{id}/disconnect`
- `GET /api/dvr/devices/{id}/status`
- `POST /api/dvr/devices/{id}/stream/stop`
- `GET /api/dvr/devices/{id}/stream?channel=1&stream=sub&token=<superadmin_jwt>`
