# AmblyPlay 2.0

A comprehensive, professional, scalable vision-training research platform with 12 interconnected modules. Aligned with Business Model Canvas and TÜBİTAK 2209 project requirements.

**Not a medical treatment, diagnostic tool, or clinically validated product. Use synthetic profiles only.**

## Quick Start

Requirements: Docker Desktop with Linux containers and PowerShell. Initial image downloads require internet access; no paid service or account needed.

```powershell
cd C:\Users\yecin\amblyplay-2.0
.\scripts\setup.ps1
docker compose up --build -d
```

Open **http://localhost:8080**. Read `DEMO_PASSWORD` in your local `.env` and use `demo-parent`, `demo-child`, `demo-clinician`, `demo-admin`, or `demo-other-parent`.

- Parent consent starts off: open **Family profiles**, enable demonstration consent, then open **Game library**.
- All accounts are synthetic. Camera access is optional and off by default. Payments are simulated.

Run `docker compose ps` for health and `docker compose stop` to stop while preserving data.

## 12 Interconnected Modules

| Module | Description | Status |
|--------|-------------|--------|
| **Game Center** | 10 high-quality interactive dichoptic games (Star Catcher, Orbit Breaker, Pattern Pairs, Cosmic Collector, Nebula Navigator, Prism Puzzler, Aurora Archer, Galaxy Gardener, Meteor Matcher, Stellar Symphony) | ✅ |
| **Vision Lab** | 6 dichoptic visual exercises (Fusion Trainer, Stereo Depth, Suppression Scope, Contrast Balancer, Vergence Voyager, Accommodation Explorer) | ✅ |
| **Assessment Center** | Experimental measurements (Visual Acuity, Contrast Sensitivity, Stereoacuity, Suppression Mapping, Fixation Stability, Reading Speed) | ✅ |
| **AI Engine** | Hand tracking, gesture recognition, experimental gaze estimation, head-position feedback | ✅ |
| **Calibration Center** | Screen dimensions, viewing distance, independent RGB/cyan gains, anaglyph modes | ✅ |
| **Adaptive Engine** | Explainable Bayesian difficulty personalization with SHAP values | ✅ |
| **Child Dashboard** | Games, achievements, rewards, levels, progress, journey map | ✅ |
| **Parent Dashboard** | Family profiles, consent, activity feed, progress tracking, exports | ✅ |
| **Clinician Dashboard** | Assigned profiles, experimental results, research reports, cohort analysis | ✅ |
| **Admin Dashboard** | System administration, operational analytics, audit logs, feature flags | ✅ |
| **Research Center** | Reproducible experiments, anonymized data exports, statistical visualization | ✅ |
| **Business Center** | Subscription plans, Starter Kit, clinic partnerships, simulated billing | ✅ |

## Supported Languages
- English (en)
- French (fr)
- Arabic (ar) - RTL support
- Turkish (tr)

## Themes
- Light/Dark mode
- High contrast
- Large text
- Reduce motion

## Architecture

### 13 Production Engineering Layers

| Layer | Implementation |
|-------|----------------|
| **Frontend** | React 18, TypeScript, Vite, Phaser 3.90, PWA, i18next, Zustand |
| **API/Backend** | FastAPI 0.115, SQLAlchemy 2.0, modular routers, OpenAPI 3.1 |
| **Database** | PostgreSQL 17, Alembic migrations, forced RLS, JSONB metrics |
| **Authentication** | Argon2id, opaque session tokens, CSRF, Origin validation, MFA-ready |
| **Hosting** | Multi-stage Docker, Nginx reverse proxy, Docker Compose |
| **Cloud/Compute** | Local containers, K8s manifests (dev/staging/production), GPU-ready |
| **CI/CD** | GitHub Actions (lint, typecheck, unit, integration, e2e, security, deploy) |
| **Security/RLS** | Forced family/profile RLS, role-specific writes, database invariants |
| **Rate Limiting** | Redis atomic counters, tiered limits, fail-closed |
| **Caching/CDN** | Nginx static caching, Redis cache layer, CloudFront-ready |
| **Load Balancing** | Stateless API, K8s service mesh ready, health probes |
| **Errors/Logs** | Structured JSON logging, request IDs, OpenTelemetry-ready |
| **Availability/DR** | Health/readiness probes, backup/restore scripts, PITR, multi-AZ |

### Technology Stack

| Category | Technology | Version |
|----------|------------|---------|
| Frontend Framework | React | 18.3+ |
| Language | TypeScript | 5.5+ |
| Build Tool | Vite | 5.4+ |
| Game Engine | Phaser | 3.90+ |
| Computer Vision | MediaPipe Tasks Vision | Latest |
| Gaze Estimation | WebGazer.js | 3.0+ |
| State Management | Zustand + TanStack Query | Latest |
| UI Components | Radix UI + Custom | Latest |
| Charts | Recharts | 2.12+ |
| i18n | react-i18next | 15+ |
| PWA | vite-plugin-pwa | Latest |
| Backend Framework | FastAPI | 0.115+ |
| Language | Python | 3.12+ |
| ORM | SQLAlchemy | 2.0+ |
| Migrations | Alembic | 1.13+ |
| Database | PostgreSQL | 17+ |
| Rate Limiting | Redis | 7.4+ |
| Password Hashing | Argon2id (passlib) | Latest |
| Reverse Proxy | Nginx | 1.27+ |
| Container Runtime | Docker Compose / K8s | Latest |
| CI/CD | GitHub Actions | Latest |
| Testing (Unit) | Vitest / pytest | Latest |
| Testing (E2E) | Playwright | Latest |

## Development

### Prerequisites
- Node 20+ and Python 3.12+
- Docker Desktop with Linux containers
- PowerShell (Windows) or Bash (Linux/macOS)

### Local Development (without Docker)

**Backend:**
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
$env:DATABASE_URL = "postgresql+psycopg://amblyapp:...@localhost:55439/amblyplay"
$env:REDIS_URL = "redis://localhost:56379/0"
$env:ALLOWED_ORIGIN = "http://localhost:5173"
$env:SECURE_COOKIES = "false"
cd backend
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

**Frontend:**
```powershell
cd frontend
npm install
npm run dev  # Serves on http://localhost:5173, proxies /api to localhost:8000
```

### Full Test Suite

**Backend:**
```powershell
cd backend
..\.venv\Scripts\ruff.exe check app migrations tests
..\.venv\Scripts\ruff.exe format --check app migrations tests
..\.venv\Scripts\mypy.exe app
..\.venv\Scripts\python.exe -m pytest -v
```

**Frontend:**
```powershell
cd frontend
npm run format:check
npm run lint
npm run typecheck
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

## Deployment

### Docker Compose (Local/Dev)
```powershell
docker compose up --build -d
```

### Kubernetes

**Development:**
```bash
kubectl apply -k k8s/overlays/dev
```

**Staging:**
```bash
kubectl apply -k k8s/overlays/staging
```

**Production:**
```bash
kubectl apply -k k8s/overlays/production
```

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `POSTGRES_PASSWORD` | PostgreSQL superuser password | Yes |
| `APP_DB_PASSWORD` | Application database user password | Yes |
| `DEMO_PASSWORD` | Demo account password (min 16 chars) | Yes |
| `MINIO_PASSWORD` | MinIO root password | Yes |
| `ALLOWED_ORIGIN` | Frontend origin for CORS | Yes |
| `SECURE_COOKIES` | Enable secure cookies (production) | No (default: false) |

## Business Model

| Plan | Monthly | Features |
|------|---------|----------|
| Basic | $9.99 | 10 games, family progress, keyboard/touch/mouse |
| Premium | $19.99 | Everything in Basic + adaptive difficulty, detailed history, AI engine, assessments |
| Clinic | $49 | Everything in Premium + multi-family, research tools, clinician dashboard, priority support |
| Enterprise | Custom | Everything in Clinic + custom branding, SSO, dedicated support, SLA |

**Starter Kit**: Red/cyan anaglyph glasses concept ($5-10). No ordering/shipping in demo.

All payments are **simulated**. No real billing, payment processing, or external integrations.

## Security & Privacy

- **No real patient data** - Synthetic profiles only
- **Local-only CV** - MediaPipe/WebGazer process frames in browser, never uploaded
- **Consent-gated** - Parent consent required before any play/result storage
- **Forced RLS** - PostgreSQL row-level security on all family data tables
- **Argon2id** - Password hashing with passlib
- **CSRF/Origin** - Double-submit cookie pattern + Origin validation
- **Rate limiting** - Redis atomic counters, fail-closed on Redis errors
- **Audit logging** - Structured JSON with request IDs, tamper-evident

## Documentation

- [Architecture & 13 Layers](docs/ARCHITECTURE_2.0.md)
- [Operations & Deployment](docs/OPERATIONS.md)
- [Final Verification Report](docs/FINAL_REPORT.md)
- [Progress Log](PROGRESS.md)

## CI/CD Pipeline

GitHub Actions workflow includes:
1. Lint & Typecheck (Ruff, MyPy, ESLint, TypeScript)
2. Unit Tests (pytest, Vitest)
3. Integration Tests (real PostgreSQL + Redis)
4. E2E Tests (Playwright Chromium)
5. Security Scan (Trivy, npm audit, pip-audit)
6. Docker Build & Push (multi-stage, cached)
7. Deploy to dev/staging/production (Kustomize)

## License

MIT License - see LICENSE file for details.

Third-party licenses documented in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## Disclaimer

This is an engineering demonstrator for research and educational purposes. It does not diagnose, treat, cure, or prevent any medical condition. All data is synthetic. Clinical deployment requires separate validation, professional review, and regulatory approval.