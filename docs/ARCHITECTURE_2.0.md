# AmblyPlay 2.0 Architecture

## Vision
A comprehensive, professional, scalable vision-training research platform with 12 interconnected modules, aligned with Business Model Canvas and TÜBİTAK 2209 project requirements.

## System Overview

```mermaid
flowchart TD
    Browser[React 18 + TypeScript + Vite] --> Nginx[Nginx Reverse Proxy + Static Cache]
    Camera[Optional Camera] --> LocalCV[MediaPipe + WebGazer + Custom CV in Browser]
    LocalCV --> Browser
    Nginx --> API[FastAPI Modular Monolith]
    API --> PG[(PostgreSQL 17 + Forced RLS)]
    API --> Redis[(Redis 7 Rate Limiting + Cache)]
    Migration[Alembic Migrations + Seed] --> PG
    S3[(MinIO/S3 Compatible Storage)] --> API
    Workers[Background Workers: Analytics, Export, ML] --> API
    Workers --> PG
    Workers --> Redis
```

## 12 Interconnected Modules

### 1. Game Center (10+ Dichoptic Games)
- **Engine**: Phaser 3.90+ with custom WebGL dichoptic pipeline
- **Games**: Star Catcher, Orbit Breaker, Pattern Pairs + 7 new games
- **New Games**: 
  - Cosmic Collector (catching/coordination)
  - Nebula Navigator (maze/tracking)
  - Prism Puzzler (pattern matching)
  - Aurora Archer (aiming/timing)
  - Galaxy Gardener (nurturing/planning)
  - Meteor Matcher (memory/recognition)
  - Stellar Symphony (rhythm/coordination)
- **Features**: Adaptive difficulty, real-time analytics, gesture control, gaze-aware gameplay

### 2. Vision Lab (6 Dichoptic Exercises)
- **Exercises**: 
  1. Fusion Trainer (binocular fusion)
  2. Stereo Depth Trainer (stereoacuity)
  3. Suppression Scope (suppression mapping)
  4. Contrast Balancer (contrast sensitivity)
  5. Vergence Voyager (convergence/divergence)
  6. Accommodation Explorer (focus flexibility)
- **Output**: Quantitative metrics, progress tracking, clinician reports

### 3. Assessment Center
- **Measurements**:
  - Visual Acuity (logMAR, ETDRS-style)
  - Contrast Sensitivity (Pelli-Robson, CSV-1000)
  - Stereoacuity (Randot, TNO, Frisby)
  - Suppression Mapping (Worth 4-dot, Bagolini)
  - Fixation Stability (BCEA)
  - Reading Speed (MNREAD)
- **Framework**: jsPsych + jspsych-psychophysics integration
- **Standards**: Experimental only, not diagnostic

### 4. AI Engine
- **Hand Tracking**: MediaPipe Hands (existing, enhanced)
- **Gesture Recognition**: Custom gesture classifier (point, pinch, swipe, grab, rotate)
- **Gaze Estimation**: WebGazer.js (experimental, opt-in)
- **Head Position**: MediaPipe Face Mesh + pose estimation
- **Privacy**: All processing local, no uploads, explicit consent per feature

### 5. Calibration Center
- **Screen**: Physical dimensions (mm), DPI detection, resolution
- **Viewing Distance**: ArUco marker + webcam, manual entry, ultrasonic (future)
- **Color Channels**: Independent R/G/B/Cyan gain, gamma, swap
- **Anaglyph**: Red-cyan, red-green, blue-yellow presets
- **Validation**: FrACT-style verification procedures

### 6. Adaptive Engine
- **Algorithm**: Bayesian knowledge tracing + multi-armed bandit
- **Explainability**: SHAP values, feature importance, natural language reasons
- **Personalization**: Per-game, per-exercise, per-user
- **Constraints**: Bounded (levels 1-10), safety-first, clinician override
- **Data**: Gameplay metrics, assessment results, CV signals (opt-in)

### 7. Child Dashboard
- **Gamification**: Levels, XP, badges, streaks, daily quests
- **Rewards**: Cosmetic (avatars, themes, particles), no pay-to-win
- **Progress**: Visual journey map, skill trees, comparative charts
- **Accessibility**: High contrast, large text, screen reader, switch control
- **Languages**: EN, FR, AR (RTL), TR

### 8. Parent Dashboard
- **Family**: Multiple profiles, role assignment, consent management
- **Activity**: Real-time play feed, session history, time limits
- **Progress**: Detailed analytics, trend charts, milestone alerts
- **Controls**: Content filters, difficulty bounds, break reminders
- **Export**: PDF reports, JSON/CSV data, clinician sharing

### 9. Clinician Dashboard
- **Profiles**: Assigned families, read-only or collaborative
- **Assessments**: Schedule, administer, review experimental results
- **Reports**: Auto-generated PDF/HTML with statistical analysis
- **Research**: Cohort views, anonymized aggregates, IRB tools
- **Communication**: Secure notes, referral workflows (simulated)

### 10. Admin Dashboard
- **System**: User management, role assignment, audit logs
- **Analytics**: Usage metrics, performance, error rates
- **Configuration**: Feature flags, content management, A/B tests
- **Security**: Session monitoring, anomaly detection, compliance
- **Operations**: Backup status, migration history, health checks

### 11. Research Center
- **Experiments**: Protocol builder, randomization, blinding
- **Data**: Anonymized exports (JSON, CSV, Parquet), FAIR principles
- **Statistics**: Built-in viz (recharts), R/Python notebook export
- **Reproducibility**: Versioned protocols, containerized environments
- **Ethics**: Consent tracking, IRB integration points, data governance

### 12. Business Center
- **Plans**: Basic ($9.99), Premium ($19.99), Clinic ($49), Enterprise (custom)
- **Starter Kit**: Physical product info, AR preview, order simulation
- **Partnerships**: Clinic onboarding, volume pricing, co-branding
- **Billing**: Simulated only, Stripe-ready interfaces, webhook handlers
- **Analytics**: MRR, churn, LTV, cohort analysis (simulated)

## 13 Production Engineering Layers

| Layer | Implementation | AmblyPlay 2.0 Enhancement |
|-------|---------------|---------------------------|
| 1. Frontend | React 18, TS, Vite, Phaser | Micro-frontends, PWA, i18n, a11y, design system |
| 2. API/Backend | FastAPI, SQLAlchemy | Modular routers, OpenAPI 3.1, GraphQL gateway (optional) |
| 3. Database | PostgreSQL 17, RLS | Partitioning, materialized views, TimescaleDB (analytics) |
| 4. Auth/Permissions | Argon2id, Sessions, RBAC | OIDC/OAuth2 ready, MFA, device trust, passkeys |
| 5. Hosting | Docker Compose, Nginx | K8s manifests, Helm charts, multi-env (dev/stage/prod) |
| 6. Cloud/Compute | Local containers | GPU workers (CV/ML), spot instances, autoscaling |
| 7. CI/CD | GitHub Actions | Multi-stage, security scans, perf benchmarks, e2e matrix |
| 8. Security/RLS | Forced RLS, CSP, CSRF | WAF, secrets rotation, SBOM, vulnerability scanning |
| 9. Rate Limiting | Redis atomic counters | Distributed, tiered, adaptive, DDoS mitigation |
| 10. Caching/CDN | Nginx static, API no-store | Redis cache layer, CloudFront/Cloudflare ready |
| 11. Load Balancing | Single API | HAProxy/NGINX upstream, health checks, sticky sessions |
| 12. Errors/Logs | Structured JSON, audit | OpenTelemetry, Loki/Grafana, Sentry-ready, correlation IDs |
| 13. Availability/DR | Backup/restore scripts | Multi-AZ, point-in-time recovery, RTO/RPO targets |

## Data Architecture

### Core Entities (Extended)
```
User ←→ Membership → Tenant (Family/Clinic)
    ↓
Profile (Child/Patient) ←→ Consent (Append-only, Versioned)
    ↓
GameSession / ExerciseSession / AssessmentSession
    ↓
Metrics (JSONB, flexible schema)
    ↓
AdaptationLog (Explainable AI decisions)
    ↓
Achievement / Reward / Badge
    ↓
ExportJob / ResearchDataset
```

### New Tables
- `games` - Game definitions, versions, assets
- `exercises` - Vision exercise definitions
- `assessments` - Assessment protocols, jsPsych timelines
- `calibrations` - Per-profile calibration profiles
- `cv_sessions` - Computer vision opt-in sessions
- `adaptation_rules` - Engine configuration
- `achievements` - Gamification definitions
- `research_protocols` - Experiment definitions
- `subscriptions` - Enhanced with entitlements, trials
- `audit_events` - Extended with GDPR/privacy fields

## Technology Stack (Updated)

| Category | Technology | Version |
|----------|------------|---------|
| Frontend Framework | React | 18.3+ |
| Language | TypeScript | 5.5+ |
| Build Tool | Vite | 5.4+ |
| Game Engine | Phaser | 3.90+ |
| Computer Vision | MediaPipe Tasks Vision | Latest |
| Gaze Estimation | WebGazer.js | 3.0+ |
| State Management | Zustand + TanStack Query | Latest |
| UI Components | Radix UI + Tailwind CSS | Latest |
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
| Linting | ESLint / Ruff | Latest |
| Type Checking | TypeScript / mypy | Latest |
| Observability | OpenTelemetry + Prometheus | Latest |

## Security Model

### Defense in Depth
1. **Network**: Localhost-only by default, TLS termination at ingress
2. **Application**: CSP, HSTS, CSRF, Origin validation, request size limits
3. **Authentication**: Argon2id, short-lived sessions, rotation, MFA-ready
4. **Authorization**: RBAC + ABAC, forced RLS at database layer
5. **Data**: Encryption at rest (PostgreSQL TDE), in transit (TLS 1.3)
6. **Privacy**: Data minimization, local-only CV, consent-gated features
7. **Audit**: Immutable logs, tamper-evident, GDPR Art. 30 ready
8. **Supply Chain**: SBOM generation, dependency scanning, signed images

### Compliance Alignment
- **GDPR**: Lawful basis, consent, right to erasure, portability, DPIA ready
- **HIPAA**: No PHI stored, BAA-ready architecture, audit controls
- **ISO 27001**: Risk assessment, asset management, incident response
- **FDA SaMD**: Not a medical device, clear boundaries documented
- **TÜBİTAK**: Research data management, ethics committee integration points

## Deployment Topology

### Local Development
```
docker compose -f compose.yaml -f compose.dev.yaml up --build
```
- Hot reload frontend/backend
- Local PostgreSQL, Redis, MinIO
- Self-signed TLS certificates

### Staging
```
kubectl apply -k k8s/overlays/staging
```
- K3s/K8s cluster
- Managed PostgreSQL (Cloud SQL/RDS)
- Managed Redis (Memorystore/ElastiCache)
- External S3 (MinIO/Cloudflare R2)
- TLS via cert-manager + Let's Encrypt

### Production
```
kubectl apply -k k8s/overlays/production
```
- Multi-AZ K8s (EKS/GKE/AKS)
- PostgreSQL cluster (Patroni/Crunchy)
- Redis Cluster/Sentinel
- CDN (CloudFront/Cloudflare)
- WAF, DDoS protection
- Full observability stack

## Development Phases

### Phase 1: Foundation (Weeks 1-2) ✓
- [x] Repository setup, architecture documentation
- [x] Enhanced database schema with migrations
- [x] Core API structure with modular routers
- [x] Frontend design system, i18n, PWA setup

### Phase 2: Game Center Expansion (Weeks 3-5)
- [ ] 7 new Phaser games with dichoptic support
- [ ] Game registry, asset pipeline, versioning
- [ ] Adaptive difficulty integration
- [ ] Gesture/gaze control hooks

### Phase 3: Vision Lab & Calibration (Weeks 6-7)
- [ ] 6 vision exercises with metrics
- [ ] Calibration wizard (screen, distance, color)
- [ ] FrACT-style validation procedures
- [ ] Clinician exercise prescription

### Phase 4: Assessment Center (Weeks 8-9)
- [ ] jsPsych integration framework
- [ ] 6 assessment types implementation
- [ ] Experimental results storage & reporting
- [ ] Statistical visualization

### Phase 5: AI Engine (Weeks 10-11)
- [ ] Enhanced MediaPipe integration
- [ ] Custom gesture classifier
- [ ] WebGazer gaze estimation
- [ ] Head position feedback
- [ ] Privacy controls & consent

### Phase 6: Adaptive Engine (Week 12)
- [ ] Bayesian knowledge tracing
- [ ] Multi-armed bandit for content selection
- [ ] SHAP explainability
- [ ] Clinician override & safety bounds

### Phase 7: Dashboards & UX (Weeks 13-15)
- [ ] Child: Gamification, journey map, RTL support
- [ ] Parent: Family management, exports, controls
- [ ] Clinician: Assessments, reports, cohorts
- [ ] Admin: System ops, analytics, security
- [ ] Research: Protocol builder, exports, stats
- [ ] Business: Plans, Starter Kit, partnerships

### Phase 8: Backend Hardening (Week 16)
- [ ] Comprehensive RLS policies
- [ ] Rate limiting tiers
- [ ] Caching strategy
- [ ] Background workers (Celery/RQ)
- [ ] OpenTelemetry instrumentation

### Phase 9: DevOps & Deployment (Weeks 17-18)
- [ ] K8s manifests + Helm charts
- [ ] GitHub Actions: build, test, security, deploy
- [ ] Backup/restore automation
- [ ] Disaster recovery procedures
- [ ] Performance benchmarks

### Phase 10: Testing & Documentation (Weeks 19-20)
- [ ] Unit/integration/e2e/test coverage >80%
- [ ] Accessibility audit (WCAG 2.1 AA)
- [ ] Security penetration testing
- [ ] Load testing (k6)
- [ ] Complete documentation suite
- [ ] License inventory & attribution

## License & Attribution Strategy

All external integrations must:
1. Use permissive licenses (MIT, Apache-2.0, BSD-3)
2. Preserve copyright notices
3. Document in `THIRD_PARTY_LICENSES.md`
4. Verify no GPL/viral licenses in dependency chain
5. Prefer self-hosted assets over CDN dependencies

### Approved Integrations
| Repository | License | Use Case | Status |
|------------|---------|----------|--------|
| MediaPipe | Apache-2.0 | Hand/face tracking | ✅ Integrated |
| WebGazer.js | MIT | Gaze estimation | 🔄 Planned |
| jsPsych | MIT | Assessment framework | 🔄 Planned |
| jspsych-psychophysics | MIT | Psychophysics assessments | 🔄 Planned |
| Phaser | MIT | Game engine | ✅ Integrated |
| Radix UI | MIT | Accessible components | 🔄 Planned |
| Tailwind CSS | MIT | Utility-first CSS | 🔄 Planned |
| Recharts | MIT | Data visualization | 🔄 Planned |
| react-i18next | MIT | Internationalization | 🔄 Planned |
| vite-plugin-pwa | MIT | PWA support | 🔄 Planned |

## Risk Mitigation

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| Clinical misinterpretation | High | Medium | Explicit disclaimers, clinician-only assessments, IRB review |
| CV privacy violation | High | Low | Local-only processing, opt-in, no storage, regular audits |
| RLS bypass | High | Low | Forced policies, integration tests, separate DB roles |
| Performance at scale | Medium | Medium | Load testing, caching, read replicas, connection pooling |
| Accessibility gaps | Medium | Medium | WCAG audit, screen reader testing, keyboard navigation |
| Dependency vulnerabilities | Medium | High | Dependabot, SBOM, pinned versions, regular updates |
| Data loss | High | Low | Automated backups, point-in-time recovery, cross-region replication |

## Success Criteria

### Technical
- [ ] All 12 modules functional and integrated
- [ ] 10+ games, 6 exercises, 6 assessments playable
- [ ] Test coverage >80% (unit), >60% (integration), 10+ E2E scenarios
- [ ] Lighthouse score >90 (Performance, Accessibility, Best Practices, SEO, PWA)
- [ ] Zero critical/high vulnerabilities in dependency scan
- [ ] Docker Compose + K8s deployment verified

### Product
- [ ] Child completes 60-min session without friction
- [ ] Parent views actionable progress in <3 clicks
- [ ] Clinician generates report in <2 min
- [ ] Researcher exports anonymized dataset in <1 min
- [ ] Admin detects anomaly in <5 min

### Business
- [ ] All 4 plan tiers simulated end-to-end
- [ ] Starter Kit AR preview functional
- [ ] Clinic onboarding flow complete
- [ ] Partnership agreement template ready

---

*Document Version: 2.0.0*  
*Last Updated: 2026-12-13*  
*Classification: Internal - Engineering Demonstrator*