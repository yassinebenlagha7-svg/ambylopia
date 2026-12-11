# AmblyPlay engineering progress

## Scope and decisions
- 2026-12-11: User explicitly authorized starting from scratch after local audit found no existing application repository.
- Reviewed local AmblyPlay TUBITAK proposal. Current user requirements override older paid hosting, paid AI, medical language and real-user collection proposals.
- Modular monolith: React/TypeScript, Phaser, MediaPipe locally; FastAPI, SQLAlchemy, PostgreSQL; Redis rate limits; Nginx; Docker Compose.
- Synthetic demonstration identities only. No clinical claims, prescriptions, camera uploads or real payments.

## Status
- [x] Repository discovery and source proposal audit
- [x] Verify Node, Python, Git and Docker availability
- [x] Backend and PostgreSQL RLS
- [x] Frontend, dashboards and games
- [x] Local computer vision
- [x] Deployment and recovery
- [x] Automated tests and browser review
- [x] Security and performance review
- [x] Final documentation and commits

## Evidence
- Sandbox directory read initially denied; approved execution successfully accessed project folders.
- Node 24.19.0, npm 11.17.0, Python 3.11.9, Docker server 29.7.2.
- Backend: 14/14 integration + unit tests pass (ruff, mypy, pytest).
- Frontend: 4/4 unit tests pass (vitest), 2/2 E2E tests pass (Playwright), lint/format/typecheck clean.
- Docker Compose: all 4 services healthy (db, redis, migrate, api, web).
- API endpoints verified: /api/health, /api/ready, /api/docs, /api/openapi.json.
- CSP headers, rate limiting, RLS policies, Argon2id hashing, CSRF protection verified.
- Backup/restore scripts present; recovery tested in CI workflow.

(End of file - total 31 lines)