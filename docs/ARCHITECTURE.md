# AmblyPlay architecture

AmblyPlay is a modular monolith. nginx serves a same-origin React application
and proxies `/api` to FastAPI. PostgreSQL is the source of truth, and Redis holds
only rate-limit counters. Everything runs locally and needs no paid service. The
product is an engineering demonstrator that uses synthetic data. It is not a
validated treatment.

```mermaid
flowchart LR
  subgraph Browser["Browser (all camera processing stays here)"]
    direction TB
    App[App shell<br/>hash routes, role-filtered nav, themes]
    Pages[Pages: Dashboard, Games, Settings,<br/>Profiles, Report, Plans, Privacy, Admin]
    Player[GamePlayer<br/>glasses check, pause, results]
    Engine[game/: BaseScene + 5 scenes<br/>dichoptic colour model, heatmap, staircase]
    Vision[vision/: MediaPipe Face & Hand Landmarker<br/>EngagementTracker -> aggregates only]
    App --> Pages --> Player --> Engine
    Vision --> Player
  end
  Browser -->|HTTPS same origin, cookie + CSRF| Nginx[nginx-unprivileged<br/>CSP, COOP, caching, /api proxy]
  Nginx --> API
  subgraph API[FastAPI process x WEB_CONCURRENCY]
    MW[guard middleware<br/>body cap, rate limit, request ID,<br/>security headers, JSON logs, metrics]
    R[routers: health, auth, profiles,<br/>sessions, family, admin]
    S[services: adaptive, analytics<br/>pure functions]
    D[deps: identity, RLS context,<br/>consent, audit]
    MW --> R --> D
    R --> S
  end
  D --> PG[(PostgreSQL 17<br/>forced RLS, runtime role amblyapp)]
  MW --> Redis[(Redis 7<br/>fixed-window counters)]
  Migrate[migrate job: Alembic as amblyowner<br/>+ idempotent synthetic seed] --> PG
```

## Before and after this engineering pass

| Area | Before (2.0 commit 273f58b) | After |
|---|---|---|
| Build | Backend could not import (42 undefined names). Frontend did not compile (unbalanced JSX, Tailwind classes without Tailwind). `npm ci` failed on an out-of-sync lockfile | Reproducible: pinned npm versions, a universal lock for `requirements.txt`, a verified model checksum, and the image builds cleanly |
| Backend shape | One 600-line `main.py` | Routers, dependencies, and pure `services/` units for adaptation and analytics |
| Dichoptic rendering | WebGL post-shader that scaled whole channels (no effect on the Canvas fallback; barely visible on a dark background) | Each object's colour deviates from a shared background only in its eye's channel; fellow-eye contrast and calibration scale that deviation |
| Adaptation | Game pace only | Pace **and** fellow-eye contrast, with every change logged with its reason; manual mode; clinician-editable fields |
| Games | 3 | 5 (Glow Finder contrast staircase, Comet Tracker pursuit) |
| Analytics | Totals and a line chart | Trends, spatial heatmap, activity, achievements, insights that state their evidence, printable report |
| Camera | Hand control | Hand control plus an optional session monitor (presence, distance, head turn, auto-pause) whose aggregates need parent permission |
| Infra | MinIO/SILO in compose but unused; proxy shared one rate-limit bucket for everyone | No object store (nothing uses one); per-client limits behind a trusted proxy; `/api/metrics` private; configurable ports; disposable e2e stack |
| Tests | Several unit tests, v1 e2e | 43 pytest (real Postgres and Redis, including RLS), 18 Vitest, 7 Playwright scenarios with axe scans |

## Backend modules (`backend/app`)

| Module | Responsibility |
|---|---|
| `main.py` | App factory and `guard` middleware: 16 KiB body cap; Redis rate limits (API 120/min, login 10/min per IP and 20/min per username) that fail closed; request IDs; security headers; one JSON log line per request; in-process Prometheus counters at `/api/metrics`, which nginx blocks publicly |
| `deps.py` | Session lookup, `set_config('app.user_id')` for RLS, profile lookup with an advisory lock, consent checks, audit writes, lazy creation of training settings |
| `routers/*.py` | Thin HTTP layer: validation, role checks, mapping to services |
| `services/adaptive.py` | Pace recommendation and the fellow-eye contrast step. Pure and unit-tested |
| `services/analytics.py` | Dashboard aggregation (14-day activity, trend, per-game, heatmap, engagement, achievements, insights). Pure |
| `schemas.py` | Pydantic models with `extra="forbid"` and bounds on every field, plus cross-field checks (heatmap totals cannot exceed attempts) |
| `migrations/` | Explicit DDL. `0003` adds `training_settings` and `contrast_changes` (append-only) and the session columns, all with forced RLS |

## Data and authorization

The seed utility provisions users with the parent, child, clinician or admin
role. Memberships assign them to families.

| Role | Can | Cannot |
|---|---|---|
| Parent | Create fictional profiles, grant or withdraw consent, play, change every training setting, export, erase | See other families |
| Child | Play its own profile, see its simplified home | Change settings or consent, see plans or admin pages |
| Clinician | Read assigned families; change calibration, contrast mode, fellow contrast and daily limit | Allow camera features, record consent, erase |
| Admin | Operational overview and audit metadata | Read family dashboards |

The API validates the session and then sets `app.user_id` for the current
transaction. PostgreSQL policies decide row visibility through `SECURITY DEFINER`
helpers (`app_role()`, `app_access()`) that have a fixed `search_path`. The
runtime role `amblyapp` does not own tables and cannot bypass RLS. Only the
one-shot migration job uses the owner role. `contrast_changes` is append-only:
the runtime role has no `UPDATE` grant on it.

Consent is append-only, and the latest record gates play and result storage.
Erasing a profile deletes its sessions, consents, settings and contrast history,
disables the linked child account, and revokes its sessions. Audit rows keep only
action names and synthetic identifiers.

## Dichoptic rendering (`frontend/src/game`)

All games share the background colour B = (20, 26, 38). An object meant for the
red-filtered eye differs from B only in the red channel, so the cyan lens shows
it as background and it disappears for that eye. The reverse holds for cyan
objects. The deviation is multiplied by:

- the per-child **calibration gain** for that channel (glasses check, 0.2–1.0),
  which compensates for filter leakage on a particular display and pair of
  glasses;
- the **fellow-eye contrast** (0.1–1.0), if the channel belongs to the fellow eye.

`dichoptic.ts` holds this model, and `game.test.ts` tests it. A binocular frame
and grid seen by both eyes support fusion. Every scene reports hits and misses
by screen cell on a 4×3 grid (`heatmap.ts`).

## Session monitor (`frontend/src/vision`)

The monitor only runs when the parent has enabled camera features and the user
starts it in the player. Each video frame goes through MediaPipe Face Landmarker
in WebAssembly. Model and runtime are self-hosted, so the CSP needs no external
origin. `monitor-core.ts` reduces each frame to three numbers:

- face present or not;
- approximate distance, from iris width in pixels × focal length ÷ an assumed
  iris diameter of 11.7 mm;
- head yaw.

`EngagementTracker` keeps only running totals: the share of time a face was
visible, the share of time at or above 35 cm, the median distance, and the
number of auto-pauses. Frames and landmarks are never stored or sent.

## Decisions

1. **No object store.** The 2.0 compose added MinIO (and an uncommitted change
   swapped it for a SILO image), but no code used it. Removing it eliminates an
   unused service, its credentials and its attack surface. Exports are generated
   on request.
2. **Phaser 3.90, not Phaser 4.** 3.90 is the version in use and stable.
   The game module sits behind `createGame()`, so a renderer migration stays
   local to that module.
3. **No WebGazer.** It is GPL-3.0 (incompatible with this MIT project for
   distribution) and gaze-point regression is not needed for the features
   implemented. MediaPipe's Apache-2.0 landmark models cover presence, distance
   and head pose.
4. **Rules, not models, for adaptation.** Deterministic, bounded and explained
   in plain text. No machine-learning model is trained on children's data.
5. **Simulated plans only.** No billing provider, card fields or external
   account.
