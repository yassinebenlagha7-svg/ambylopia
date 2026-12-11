# AmblyPlay

A working local engineering demonstrator for dichoptic browser games, synthetic family dashboards, optional on-device hand control and simulated subscriptions. **Not a medical treatment, diagnostic tool or clinically validated product. Use fictional profiles only.**

## Start the complete application

Requirements: Docker Desktop with Linux containers and PowerShell. Initial image downloads require internet access; no paid service or account is needed.

```powershell
cd C:\Users\yecin\projects\amblyplay
.\scripts\setup.ps1
docker compose up --build -d
```

Open **http://localhost:8080**. Read `DEMO_PASSWORD` in your local `.env` and use `demo-parent`, `demo-child`, `demo-clinician`, `demo-admin`, or `demo-other-parent`. Never commit `.env` or share its credentials. All accounts are synthetic. Parent consent starts off: open **Family profiles**, enable demonstration consent, then open **Game library**.

Play Star Catcher, Orbit Breaker or Pattern Pairs. Keyboard/mouse/touch controls work without a camera. Display & controls adjusts the red/cyan preview and game shader. Hand control is opt-in inside a game; the model and WASM assets are self-hosted. Pause or end a round at any time, then explicitly save results to the dashboard.

Run `docker compose ps` for health and `docker compose stop` to stop while preserving data. The API documentation is at `/api/docs`; Swagger's external assets may be blocked by the strict CSP, so use `/api/openapi.json` for the machine-readable contract.

## Development and verification

Node 24 and Python 3.11 are the tested development runtimes. Full dependencies are locked in `frontend/package-lock.json` and `backend/requirements.txt`.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd ci --prefix frontend
node scripts/prepare-assets.mjs
docker compose up -d db redis
```

The complete Docker application provides the browser endpoint while local tests connect to the same dedicated synthetic database. Tests create synthetic sessions and temporarily toggle consent; use a dedicated local/CI demo environment, never a persistent real-user environment.

```powershell
cd backend
..\.venv\Scripts\ruff.exe check app migrations tests
..\.venv\Scripts\ruff.exe format --check app migrations tests
..\.venv\Scripts\mypy.exe app
..\.venv\Scripts\python.exe -m pytest -q
cd ..\frontend
npm.cmd run format:check
npm.cmd run lint
npm.cmd run build
npm.cmd test
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

For frontend iteration, run `npm run dev` in `frontend`; for local API iteration load `.env`, use `ALLOWED_ORIGIN=http://localhost:5173`, and run `uvicorn app.main:app --host 127.0.0.1 --port 8000` in `backend`. Vite proxies `/api` to that local API. Keep the browser origin consistent with the configured origin.

## Product scope

- Parent, child, clinician and administrator experiences with explicit permissions.
- Three Phaser games, red/cyan separation, WebGL gain shader, optional MediaPipe hand control.
- Consent history, revocation, family export and synthetic profile erasure.
- Game time, accuracy, completion, streaks, daily activity and recent-session history.
- Bounded explainable game difficulty suggestions without medical inference.
- Simulated Basic/Premium/Clinic changes, decline and cancellation; Starter Kit information.
- PostgreSQL forced RLS, database invariants, CSRF protection, Argon2id, hashed sessions, Redis rate limits.
- Container deployment, health probes, structured logs, backup/recovery scripts and CI workflow.

## Documentation

- [Architecture and all 13 layers](docs/ARCHITECTURE.md)
- [Local deployment, security operations and recovery](docs/OPERATIONS.md)
- [Persistent engineering progress and actual test status](PROGRESS.md)
- [Final verification report](docs/FINAL_REPORT.md)

This repository has no public signup, real payment processing, clinical recommendations, real patient data or cloud provisioning. Public/clinical deployment requires separate validation, identity workflows, TLS, operations and review; see documented boundaries.
