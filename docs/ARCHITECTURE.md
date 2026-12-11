# AmblyPlay architecture

A modular monolith serves a same-origin React application and FastAPI API. PostgreSQL is the source of truth; Redis is used only for shared rate limiting. All services run locally without a paid account. The product is an engineering demonstrator using synthetic data, never a validated treatment.

```mermaid
flowchart LR
 Browser[React dashboards and Phaser games] --> Nginx[Nginx static cache and reverse proxy]
 Camera[Optional camera] --> Local[MediaPipe in browser memory]
 Local --> Browser
 Nginx --> API[FastAPI modular monolith]
 API --> PG[(PostgreSQL forced RLS)]
 API --> Redis[(Redis rate counters)]
 Migration[One-shot migration and synthetic seed] --> PG
```

## Architecture coverage

| Layer | Implemented approach | Operating boundary |
|---|---|---|
| Frontend | React, TypeScript, accessible DOM controls, responsive CSS, lazy game module | Canvas play is visual and is not a screen-reader-equivalent game experience |
| API and logic | FastAPI, explicit input models, consent gates, server-derived score, bounded adaptation | Telemetry is client reported, not a clinical or anti-cheat measurement |
| Database | PostgreSQL, SQLAlchemy, Alembic, foreign keys, checks, indexed history | Migration owner is separated from runtime role |
| Authentication | Argon2id passwords; opaque, hashed server-side session tokens; expiry; logout; CSRF and Origin validation | Preprovisioned synthetic accounts; no real identity verification or public signup |
| Hosting | Multi-stage frontend image and nonroot API container; Compose startup health gates | Localhost binding by default; no public deployment performed |
| Cloud/compute | Container topology portable to an operator-owned Linux host | No resources provisioned; public use needs TLS, capacity review and secret handling |
| CI/CD | GitHub Actions builds, checks, real PostgreSQL tests and browser tests | Workflow prepared locally; remote workflow execution is not implied |
| Security/RLS | Forced family/profile RLS and role-specific writes; explicit endpoint RBAC; database checks | Auth/account tables are trusted-service tables; family data has RLS. No claim of legal compliance |
| Rate limits | Atomic Redis counters; separate login and API limits; fail closed on Redis errors; request size cap | Current reverse proxy means limits are per proxy peer; appropriate for local demo, must configure trusted client IPs for public scaling |
| Caching/CDN | Hashed static assets cached one year, model seven days; API no-store; gzip | No third-party CDN required; private API responses never public-cacheable |
| Load balancing | Stateless API processes with shared DB sessions and Redis | Single API instance by default; horizontal deployment needs proxy upstream discovery and client-IP policy |
| Errors/logs | Structured request IDs, timing, status; sanitized client errors; append-only runtime audit records | No external error tracker or paid telemetry; rotate Docker logs |
| Availability/recovery | Health/readiness probes, restart policies, persistent PostgreSQL volume, backup/restore scripts | Single host is not HA; availability targets require measured operations |

## Data and authorization

Users are provisioned by the seed utility with parent, child, clinician, or admin roles. Memberships assign families. A child sees only its designated synthetic profile. Clinicians can read assigned families but cannot record play or change consent. Administrators see operational audit metadata, not family dashboards. Parents create only predefined fictional characters, enable/revoke consent, export data, and erase profiles.

The API sets `app.user_id` transaction-locally after validating a session. Database policies verify memberships through narrowly scoped security-definer helper functions with a fixed search path. Runtime `amblyapp` is not a superuser, does not own tables, and cannot bypass RLS. The trusted application database credential can set identity and must remain confidential. The migration owner must never be used for ordinary API requests.

Consent is append-only within normal app workflows. Latest consent controls new play and result storage. Erasure deletes a profile, consent records and gameplay, disables an associated child account and revokes its sessions. Audit records remain minimal; restoring backups can reintroduce deleted synthetic records and requires a retention/deletion procedure.

## Games and adaptation

Star Catcher uses a cyan basket and red falling stars. Orbit Breaker uses a red ball, cyan paddle and mixed-channel bricks. Pattern Pairs places matching symbols in opposite channels. A Phaser WebGL post-process shader independently scales red and cyan gains. Keyboard, mouse and touch are always available. Browser Canvas fallback remains playable; shader gain calibration requires WebGL.

The adaptive rule considers up to five completed sessions: three or more high-accuracy sessions can increase level by one; low accuracy can decrease one; all levels remain 1–5. It never adjusts clinical settings or recommends treatment. Dashboards state their latest-500-session window. A completed game is a 60-second local round; abandoned browser sessions remain visible as started records.

## Decisions

1. Current user instructions override proposal assumptions about Supabase, paid AI, domain purchasing, Lightsail and real-user evaluation. Use FastAPI/PostgreSQL and deterministic local rules.
2. Retain Phaser 3.90's established rendering API for this demonstrator; isolate the game module for a future Phaser 4 renderer migration. Dependency versions and lockfiles record actual builds.
3. Self-host MediaPipe model and WASM assets. Camera requests happen only after an explicit in-game action. Frames/landmarks are ephemeral and never included in API schemas.
4. Simulated Basic/Premium/Clinic plans preserve the Business Model Canvas concepts. All features remain demo-accessible; no billing provider, external account or card fields exist. Starter Kit is informational only.
5. Do not invent clinical adherence or improvement. Show game time, accuracy, round completion and play streaks, with explicit limits.

Sources checked during implementation: [MediaPipe web setup](https://developers.google.com/edge/mediapipe/solutions/setup_web), [Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker), [Phaser releases](https://www.npmjs.com/package/phaser?activeTab=versions). Local AmblyPlay TUBITAK proposal supplied product and business context; no private proposal file is copied into this repository.
