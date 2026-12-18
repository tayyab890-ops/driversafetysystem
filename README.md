# DriveGuard AI

Mobile-first driver safety platform: fatigue, distraction, phone, and weapon-candidate detection with human verification. Personal drivers and fleet managers work in the **mobile app**. The **website** is marketing + legal + platform Superadmin. The **backend** is FastAPI + MediaPipe/YOLO.

---

## What’s in this repo

| Folder | What it is | Who uses it |
|--------|------------|-------------|
| **`mobile-app/`** | Expo (React Native) app — Personal Driver + Fleet Manager | Drivers & fleet managers (main product) |
| **`web-app/`** | Next.js site — marketing pages + `/superadmin` | Public visitors + platform operators |
| **`backend/`** | FastAPI API, auth, trips/alerts, WebSocket monitor, AI detectors, DB | Powers mobile + Superadmin |
| **`docs/`** | Specs, AI module notes, FYP materials | Design / thesis / handover |
| **`branding/`** | Logo assets (black / indigo / white) | Design & app icon source files |

Ignore generated folders when exploring (`node_modules`, `.next`, `venv`, `__pycache__`, `.expo`).

---

## What you can run

You usually run **backend + one client**. Options:

1. **Backend only** — API docs / health checks  
2. **Backend + mobile app** — real product path (Drive Mode, fleet triage)  
3. **Backend + web app** — marketing site + Superadmin  
4. **Mobile offline demo** — `EXPO_PUBLIC_BACKEND_MODE=in_memory` (no FastAPI needed)

There is **no** public driver/fleet web dashboard. Those live only in the mobile app.

---

## Prerequisites

- **Node.js** 20+ (for `web-app` and `mobile-app`)
- **Python** 3.11+ (for `backend`)
- Expo Go or an Android/iOS emulator for the mobile app
- Optional: Ultralytics + weights under `backend/pretrained_models/` for phone/weapon YOLO

---

## 1. Backend (FastAPI)

```bash
cd backend
python -m venv venv

# Windows
.\venv\Scripts\activate

# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
```

From the **repo root** (so the `backend` package resolves):

```bash
# Windows (uses backend\venv)
npm run dev:backend

# Or manually
.\backend\venv\Scripts\python -m uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8000
```

- API / Swagger: [http://localhost:8000/docs](http://localhost:8000/docs)
- Seed helpers (if configured): `npm run seed:backend`

Copy / edit `backend/.env` as needed for DB, SMTP, CORS, etc.

---

## 2. Mobile app (recommended client)

```bash
cd mobile-app/driver-safety
cp .env.example .env
npm install
npx expo start
```

Then open with Expo Go, an emulator, or a dev build.

**Useful env options** (see `.env.example`):

| Variable | Options |
|----------|---------|
| `EXPO_PUBLIC_API_URL` | Backend URL — use your LAN IP (e.g. `http://192.168.x.x:8000`) for a physical phone |
| `EXPO_PUBLIC_BACKEND_MODE` | `fastapi` (live) or `in_memory` (offline demo) |
| `EXPO_PUBLIC_INFERENCE_MODE` | `server` (camera → FastAPI CV; recommended) |
| `EXPO_PUBLIC_WEB_URL` | Links to Privacy / Terms on the marketing site |

**In-app modes after login**

- **Personal Driver** — Home, Drive, History, Settings  
- **Fleet Manager** — Overview, Live Fleet, Alerts, Manage  

---

## 3. Web app (marketing + Superadmin)

```bash
cd web-app
cp .env.example .env
npm install
npm run dev
```

- Marketing site: [http://localhost:3000](http://localhost:3000)  
  (home, pricing, about, contact, terms, privacy, account deletion)
- Superadmin: [http://localhost:3000/superadmin/login](http://localhost:3000/superadmin/login)

Set `NEXT_PUBLIC_API_URL` to the FastAPI base (default `http://localhost:8000`).

From repo root you can also use:

```bash
npm run dev          # web-app next dev
npm run build        # web-app production build
```

---

## Sample logins (local)

See `sample-credentials.txt`. Typical demo accounts:

| Role | Where | Notes |
|------|--------|--------|
| Personal / Fleet demo users | Mobile app | e.g. `driver@…` / `admin@…` (see sample file) |
| Platform Superadmin | Web `/superadmin/login` | Separate from fleet admin |

---

## Docs worth opening

| Doc | Topic |
|-----|--------|
| `docs/MOBILE_PRD.md` / `MOBILE_SRS.md` | Mobile product requirements |
| `docs/AI_PHONE_DETECTION.md` | Phone YOLO module |
| `docs/AI_WEAPON_DETECTION.md` | Weapon / threat candidates |
| `docs/AI_ACCIDENT_DETECTION.md` | Accident module (planned / order 3) |
| `docs/BACKEND_CHANGES_AFTER_MOBILE_APP.md` | Backend changes for mobile |

---

## Product boundaries (short)

- **Mobile** = cabin monitoring + driver/fleet operations  
- **Web marketing** = public site only  
- **Superadmin** = platform ops (orgs, users, AI engine config, billing status) — not a driver cockpit  
- AI detectors run on the **server** when the app uses `inference_mode=server`
