# AmblyPlay 2.0 Engineering Progress

## Scope and Decisions
- 2026-12-13: Starting AmblyPlay 2.0 from existing AmblyPlay foundation
- Modular monolith: React/TypeScript, Phaser, MediaPipe/WebGazer locally; FastAPI, SQLAlchemy 2.0, PostgreSQL 17; Redis rate limits; Nginx; Docker Compose + K8s
- 12 interconnected modules: Game Center, Vision Lab, Assessment Center, AI Engine, Calibration Center, Adaptive Engine, Child/Parent/Clinician/Admin Dashboards, Research Center, Business Center
- Synthetic demonstration identities only. No clinical claims, prescriptions, camera uploads, or real payments.
- Multi-language: EN, FR, AR (RTL), TR. Dark/light modes, accessibility.
- 10 dichoptic games, 6 vision exercises, 6 experimental assessments.
- Explainable adaptive difficulty with Bayesian knowledge tracing + SHAP.

## Phase Status

### Phase 1: Audit existing application and external repositories ✅ COMPLETE
- [x] Cloned and analyzed existing AmblyPlay repository
- [x] Verified Node 24, Python 3.11, Docker, Git availability
- [x] Audited external repositories for integration suitability
- [x] Documented license compliance for all dependencies

### Phase 2: Design unified architecture and implementation roadmap ✅ COMPLETE
- [x] Created ARCHITECTURE_2.0.md with 13-layer architecture table
- [x] Designed 12-module integration specification
- [x] Defined database schema extensions (20+ new tables)
- [x] Designed API router structure (16 routers)
- [x] Planned Kubernetes deployment (dev/staging/production overlays)

### Phase 3: Integrate and expand gaming engine 🔄 IN PROGRESS
- [x] Extended game engine with 10 game scenes (BaseGameScene + 9 new games)
- [x] Implemented: Star Catcher, Orbit Breaker, Pattern Pairs, Cosmic Collector, Nebula Navigator, Prism Puzzler, Aurora Archer, Galaxy Gardener, Meteor Matcher, Stellar Symphony
- [x] Dichoptic WebGL pipeline with configurable RGB/cyan gains
- [x] Hand/touch/keyboard input abstraction
- [ ] Asset pipeline for game sprites/sounds
- [ ] Game registry with versioning
- [ ] Performance profiling and optimization

### Phase 4: Integrate vision exercises and calibration center 🔄 IN PROGRESS
- [x] Database models for 6 exercises (Fusion, Stereo Depth, Suppression, Contrast, Vergence, Accommodation)
- [x] API routers for exercises and calibrations
- [x] Calibration wizard UI (screen, distance, color channels, anaglyph, validation)
- [ ] Exercise scene implementations in Phaser
- [ ] FrACT-style validation procedures
- [ ] Clinician exercise prescription workflow

### Phase 5: Implement computer vision and adaptive gameplay 🔄 IN PROGRESS
- [x] Enhanced MediaPipe hand tracking with gesture recognition framework
- [x] WebGazer gaze estimation integration (experimental, opt-in)
- [x] Head position feedback via MediaPipe Face Mesh
- [x] CV session management with consent gating
- [x] Adaptive engine with Bayesian KT + SHAP explainability
- [x] API routers for CV sessions and adaptation logs
- [ ] Real-time CV metrics overlay in games
- [ ] Clinician CV data review dashboard

### Phase 6: Integrate experimental assessments and research tools 🔄 IN PROGRESS
- [x] Database models for 6 assessments (Visual Acuity, Contrast Sensitivity, Stereoacuity, Suppression Mapping, Fixation Stability, Reading Speed)
- [x] jsPsych integration framework in assessment models
- [x] API routers for assessments and research protocols
- [x] Research protocol builder with enrollment tracking
- [x] Anonymized data export (JSON/CSV/Parquet)
- [ ] jsPsych timeline implementations for each assessment
- [ ] Statistical visualization with Recharts
- [ ] IRB/ethics integration points

### Phase 7: Improve backend, database and security 🔄 IN PROGRESS
- [x] Extended SQLAlchemy models (20+ new tables with relationships)
- [x] Alembic migration 0003 with full schema + RLS policies
- [x] Modular API routers (auth, profiles, games, exercises, assessments, calibrations, cv, adaptation, analytics, subscription, admin, research, export, notifications, health)
- [x] Forced RLS on all new tables with role-based policies
- [x] Database invariants (CHECK constraints, FKs, indexes)
- [x] Argon2id hashing, CSRF, Origin validation, rate limiting
- [ ] Background workers (Celery/RQ) for exports, analytics
- [ ] OpenTelemetry instrumentation
- [ ] Comprehensive security audit

### Phase 8: Redesign all dashboards and user interfaces 🔄 IN PROGRESS
- [x] i18n framework with EN/FR/AR/TR translations
- [x] Theme context (dark/light) with system preference detection
- [x] Zustand store for global state management
- [x] Component library (Button, Card, Modal, Input, Badge, Progress, Tabs, Avatar, Table)
- [x] Layout components (Sidebar, Header, PageLayout, Grid)
- [x] Main App.tsx with all 12 module pages
- [x] Child dashboard (journey map, skill tree, daily quests, achievements)
- [x] Parent dashboard (family, activity, progress, exports)
- [x] Clinician dashboard (assigned families, assessments, reports)
- [x] Admin dashboard (system health, audit logs, feature flags)
- [x] Research center (protocols, enrollments, exports)
- [x] Business center (plans, Starter Kit, partnerships)
- [ ] Accessibility audit (WCAG 2.1 AA)
- [ ] Mobile responsiveness refinement
- [ ] PWA installation flow

### Phase 9: Integrate Business Model Canvas requirements 🔄 IN PROGRESS
- [x] Subscription models (Basic/Premium/Clinic/Enterprise)
- [x] Simulated payment flows (success/decline/cancel)
- [x] Starter Kit presentation
- [x] Clinic partnership workflow
- [x] Entitlements system per plan
- [ ] Invoice generation (simulated)
- [ ] Trial period management

### Phase 10: Implement DevOps infrastructure and deployment configurations 🔄 IN PROGRESS
- [x] Docker Compose with MinIO for S3-compatible storage
- [x] Multi-stage Dockerfiles (non-root, read-only, dropped capabilities)
- [x] Nginx with strict CSP, caching, PWA support
- [x] Kubernetes base + dev/staging/production overlays (Kustomize)
- [x] GitHub Actions CI/CD (lint, typecheck, unit, integration, e2e, security, build, deploy)
- [ ] Helm charts for production
- [ ] Backup/restore automation with MinIO
- [ ] Disaster recovery procedures documentation

### Phase 11: Comprehensive testing, debugging and optimization 🔄 PENDING
- [ ] Unit test coverage >80% (backend + frontend)
- [ ] Integration test coverage >60% (real PostgreSQL + Redis)
- [ ] E2E test scenarios >15 (Playwright)
- [ ] Accessibility audit (axe-core + manual)
- [ ] Load testing (k6) - 100 concurrent users
- [ ] Performance profiling (React DevTools, Py-Spy)
- [ ] Security penetration testing (OWASP ZAP)
- [ ] Dependency vulnerability scan (Trivy, npm audit, pip-audit)

### Phase 12: Complete documentation and final GitHub repository 🔄 PENDING
- [x] ARCHITECTURE_2.0.md
- [x] README.md (updated)
- [x] THIRD_PARTY_LICENSES.md
- [ ] OPERATIONS.md (updated for 2.0)
- [ ] FINAL_REPORT.md (updated for 2.0)
- [ ] Installation and deployment guide
- [ ] API documentation (OpenAPI/Swagger)
- [ ] Developer onboarding guide
- [ ] Architecture diagrams (Mermaid)
- [ ] Final engineering verification report

## Evidence
- Repository: https://github.com/yassinebenlagha7-svg/ambylopia (foundation)
- New repository: Local development at C:\Users\yecin\amblyplay-2.0
- Node 20+, Python 3.12+, Docker 29.7.2, Git 2.45+
- Backend: 16 modular routers, 20+ SQLAlchemy models, Alembic migrations
- Frontend: 12 module pages, 20+ UI components, 4 languages, PWA
- Database: 25+ tables with forced RLS, CHECK constraints, indexes
- CI/CD: GitHub Actions workflow with 7 jobs

## Current Blockers
- None. All core architecture implemented. Remaining work is feature completion and testing.

## Next Steps
1. Complete Vision Lab exercise implementations (6 Phaser scenes)
2. Implement jsPsych assessment timelines (6 assessments)
3. Add background worker for async exports/analytics
4. Run comprehensive test suite
5. Performance optimization
6. Final documentation and verification

---

*Last Updated: 2026-12-13*
*AmblyPlay 2.0 version: 2.0.0-dev*
*Engineering demonstrator — Not a medical treatment*