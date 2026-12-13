# Proposal compliance audit

| | |
|---|---|
| **Authoritative source** | `AmblyPlay - TUBITAK 2209 Project Proposal (1).docx`, read in full (152 text blocks). The file `…Proposal.docx` without "(1)" has different contents and was not used. Line references `Lnn` point to the extracted proposal text, in document order. |
| **Code audited** | Branch `engineering/hardening`, commit `51fb000` (pushed to GitHub, not merged into `main`) |
| **Date** | 2026-12-13 |
| **Method** | 1. Requirements extracted from the proposal. 2. Every claim traced into the code. 3. All automated gates re-run on this commit. 4. Workflows exercised in real browsers against a fresh, synthetic-seeded stack (`scripts/e2e-stack.sh`). 5. An extra probe (Chromium, Firefox, WebKit) measured load times and tablet layouts, and classified the colour channels of every rendered game pixel. |
| **Not changed** | No application source code was modified for this audit. |

> **Scope warning.** This audit verifies *software behaviour*. It does **not**
> establish clinical validity, therapeutic effect, or legal compliance with
> KVKK or GDPR. Each of those needs a qualified external party: a clinical
> study, or a data-protection lawyer.

---

## 1. Executive summary

The application **delivers the core idea of the proposal, and in several areas
goes well beyond it.** It has five genuinely dichoptic games; pixel analysis
proves the eye separation in all three browser engines. It has calibration,
adjustable contrast and difficulty, parent dashboards with history, streaks and
charts, parental consent gating, and strong data protection by design.

**It does not yet match the proposal in four areas:**

1. **Business model.** Plan prices contradict the BMC (Free / €6 / Custom
   instead of $9.99 / $19.99 / ~$49). There is no Starter Kit page, no payment
   provider test mode, and plans unlock nothing. The Plans page also advertises
   a "Clinician caseload view" that does not exist.
2. **"AI" module.** Recommendations and summaries come from deterministic,
   explainable rules. There is no AI/ML model and no OpenAI integration, which
   the proposal names explicitly.
3. **Accounts and clinicians.**
   - There is no parent registration; accounts are seeded.
   - Child profiles are limited to five fixed synthetic nicknames.
   - Clinicians can view and adjust assigned patients one at a time, but have
     no caseload overview, no patient management, and no adherence-to-plan
     metric.
4. **Deployment.** There is no domain, hosting, HTTPS or uptime monitoring.
   These are proposal Phase 5 deliverables and need budget decisions, so they
   were never in scope for local work.

| Score (0–100) | Value |
|---|---|
| Functional compliance | **73** |
| Technical quality | **81** |
| Scientific consistency | **70** |
| Security and privacy | **64** |
| Business model compliance | **36** |
| Deployment readiness | **40** |
| **Overall proposal compliance** | **55.6 %** (35 of 63 proposal-derived requirements, weighted). **68.6 %** if you exclude the 12 items that software alone cannot satisfy: hosting, domain, real-user studies, clinician review, legal assessment. |

The method is explained in §9.

---

## 2. Proposed versus implemented architecture

| Concern | Proposal (L56–L69) | Implemented | Verdict |
|---|---|---|---|
| Frontend | HTML/CSS/JS, canvas or Phaser, any framework | React 19 + TypeScript, Phaser 3.90, Vite | **Conforms** |
| Backend, auth, DB | Supabase (auth, database, storage) | FastAPI + SQLAlchemy, PostgreSQL 17 with forced row-level security, Redis rate limits, Argon2id sessions | **Justified deviation.** Same capabilities, with stronger family isolation enforced in the database and no vendor lock-in. Storage is not needed: exports are generated on request. *Update the proposal.* |
| Hosting | AWS Lightsail, about $5–10/month | Docker Compose images ready for any Linux VM; a validated Kubernetes base | **Not deployed.** The images would run unchanged on Lightsail. *Deployment still to do.* |
| AI | OpenAI API for analysis and recommendations | Rule engine `services/adaptive.py` and `services/analytics.py`; no external AI | **Deviation, partly justified.** Rules are explainable and keep children's data on the server. But the proposal promises "AI" and budgets $60 for OpenAI. *Either update the proposal or implement (see §8).* |
| Payments | Provider test mode, e.g. Stripe sandbox | In-house simulation (`/api/subscription`, a 402 for a simulated decline) | **Deviation.** No provider. *Implement Stripe test mode or update the proposal.* |
| Camera, CV | Not in the proposal | MediaPipe on-device session monitor and hand control | **Extra** |
| Version control, CI | GitHub | GitHub plus an Actions workflow (lint, tests, e2e, axe, audits, k8s validation) | **Conforms or exceeds.** A CI run on GitHub has not been observed. |
| Glasses | Red-**blue** anaglyph (L5, L11, L66) | Red-**cyan** model: fellow or amblyopic objects deviate in R, or in G+B | **Compatible:** a blue lens passes the B component of cyan objects. Terminology is inconsistent and no test with the team's actual glasses has been done. *Align the wording and test the purchased glasses.* |

---

## 3. Verification performed (actual results, commit 51fb000)

| Gate | Result |
|---|---|
| `ruff check` / `ruff format --check` / `mypy app` | All clean: "All checks passed", "27 files already formatted", "no issues found in 20 source files" |
| `pytest -q -rA` (real PostgreSQL 17 + Redis, separate `amblyplay_test` database) | **43 passed** (21 integration, 22 unit), 1 upstream deprecation warning |
| `prettier --check`, `eslint`, `tsc --noEmit` | Clean (exit code 0) |
| `vitest run` | **18 passed** |
| `vite build` | Built in 7.1 s. Chunks: app 288.7 kB (89.9 kB gzip); Phaser 1,194 kB (318 kB gzip, lazy-loaded) |
| `npm audit` / `pip-audit` | 0 vulnerabilities / "No known vulnerabilities found" |
| Playwright e2e on a fresh seeded stack | **7 passed** (1.5 min), with axe WCAG 2 A/AA scans (no serious or critical findings) and console-error checks |
| Audit probe (Chromium 1280×800, Firefox, WebKit; headless) | See §6.1 (dichoptic pixels), §7 (performance) and the tablet results in FR/NF rows |

**Not verifiable here:**

- physical anaglyph separation through real glasses on real screens;
- webcam features with a real camera;
- production network performance and uptime;
- a GitHub Actions run;
- any real-user or clinician study.

---

## 4. Requirements traceability matrix

Status key: **PASS** = verified working. **PARTIAL** = incomplete. **FAIL** =
missing or broken. **UNVERIFIED** = no evidence possible here. **EXTRA** =
beyond the proposal.

### 4.1 Functional requirements (FR)

| ID | Requirement (source) | Status | Evidence |
|---|---|---|---|
| FR-01 | At least three playable dichoptic games (L17, L117) | **PASS** | Five scenes in `frontend/src/game/scenes/` (StarCatcher, OrbitBreaker, PatternPairs, GlowFinder, CometTracker). e2e test "all five games start, pause, end and save" passes. Rounds are saved through `POST /api/sessions/{id}/finish`. |
| FR-02 | Red/blue colour split: each eye receives different information (L5, L11) | **PASS** (software) | `game/dichoptic.ts` `eyeRgb()` and `channelFor()`; unit tests in `tests/game.test.ts`. Pixel probe §6.1: 0–6 mixed pixels in about 1.5 M classified pixels per browser. Physical separation is covered by SC-04. |
| FR-03 | Weaker eye sees the important high-contrast elements; stronger eye sees low contrast (L5) | **PASS** | Every target is drawn with `color("amblyopic")` (StarCatcher.ts:38, GlowFinder.ts:39, CometTracker.ts:24, OrbitBreaker.ts:25). Fellow-eye elements are scaled by `fellow_contrast`. Measured cyan deviation 115 = (255−26)×0.50, the profile's fellow contrast; amblyopic red deviation 235. |
| FR-04 | Adjustable colour split (L17) | **PASS** | `fellow_channel` setting ("Fellow eye channel" control in `pages/Settings.tsx`); `channelFor()` swaps the eyes; unit test "swaps with the fellow channel". |
| FR-05 | Adjustable contrast (L17) | **PASS** | Manual or adaptive contrast mode and a fellow-contrast slider (Settings §3); `PATCH /api/profiles/{id}/settings`; e2e settings test; `test_settings_roles_and_isolation`. |
| FR-06 | Adjustable difficulty (L17) | **PASS** | Pace levels 1–5 selector (`pages/Games.tsx:176–227`) with a server suggestion from `recommend()` (`services/adaptive.py`). |
| FR-07 | Calibration screen for red/blue intensity, contrast and difficulty (L82, L117) | **PASS** | Settings: "1 · Glasses check" and "2 · Colour calibration" (red and cyan gains 0.2–1.0, `schemas.py:93–94`), plus contrast. Difficulty is chosen on the Games page, not on the calibration screen. |
| FR-08 | Parent **registration** (L116) | **FAIL** | `routers/auth.py` exposes only `login`, `me` and `logout`. Accounts are created by `app/seed.py`. |
| FR-09 | Parent login (L116) | **PASS** | `POST /api/auth/login` (Argon2id, hashed session token, CSRF); e2e login test, including a wrong-password case. |
| FR-10 | Child profiles (L116) | **PARTIAL** | Create, list, consent and erase work (`routers/profiles.py:57–184`; e2e profiles test). But nicknames are restricted to five fixed synthetic values (`schemas.py:24`). There is no editable name, age or amblyopic-eye field (the eye is set indirectly via `fellow_channel`), and the limit is five profiles per family. |
| FR-11 | Play time (L118) | **PASS** | `minutes` and `today_minutes` in `services/analytics.py build_analytics()`; dashboard "Today" stat and child home "Played today". |
| FR-12 | Streaks (L118) | **PASS** | `streak_days()` (`analytics.py:43`), unit test `test_streak_counts_back_from_today_or_yesterday`, dashboard "Day streak". |
| FR-13 | Session history (L118) | **PASS** | "Play journal" table (dashboard screenshot), `history` field; the e2e test checks that a saved Comet Tracker round appears. |
| FR-14 | Progress charts (L118) | **PASS** | `charts/Charts.tsx` LineChart (accuracy, contrast), ActivityBars, SpatialHeatmap; e2e asserts the chart roles and the tooltip. |
| FR-15 | Clinician dashboard: multi-patient overview (L119) | **PARTIAL** | The clinician is linked to two families (`seed.py:120–131`) and sees each patient's dashboard through a `ProfilePicker`, labelled "Clinician view" (`Dashboard.tsx:229`). There is **no caseload table** comparing patients side by side. |
| FR-16 | Clinician adherence and performance data (L13, L119) | **PARTIAL** | Completion rate, minutes, daily activity, streak, accuracy and contrast history are available. There is **no adherence-to-prescription metric**, such as planned vs played minutes per week, missed days or last played. |
| FR-17 | Clinician patient management (L109) | **FAIL** | No way to assign or unassign patients, invite families, or keep notes. Assignment is an operator task (`docs/ARCHITECTURE.md`). |
| FR-18 | **AI-assisted** difficulty recommendations (L13, L19, L127) | **PARTIAL** | Working, tested rule-based pace and contrast adaptation (`recommend()`, `next_fellow_contrast()`; `test_adaptive_contrast_step_is_applied_and_explained`). **No AI/ML model**; repository grep for openai, anthropic and llm returns nothing. |
| FR-19 | **AI** progress summaries (L19, L120) | **PARTIAL** | `insights()` (`analytics.py:142`) produces evidence-stating summaries from rules, not AI. |
| FR-20 | Encouragement messages (L13) | **PARTIAL** | Child home greeting, remaining minutes, streak and 8 achievements (`achievements()`). No personalised encouragement messages. |
| FR-21 | Privacy notice (L84, L122) | **PARTIAL** | `pages/Privacy.tsx` covers not-a-treatment, experimental features and data minimisation. It lacks KVKK/GDPR notice elements: data controller, purposes, legal basis, retention period, data-subject rights and how to exercise them, and a contact. "KVKK" and "GDPR" appear nowhere in the UI. |
| FR-22 | Parental consent page (L88, L122) | **PARTIAL** | A per-profile consent switch (`POST /api/profiles/{id}/consent`), append-only with actor and timestamp, and enforced server-side at start and finish (`sessions.py:42, 80`). There is **no consent page** with informed-consent text or a version record. |
| FR-23 | App analytics: session length, completion rate, level reached, page load times (L53, L134, L137) | **PARTIAL** | The first three are stored and shown (`duration_seconds`, `completion_rate`, `difficulty`). **Page-load times are not collected.** |
| FR-24 | Rewards and levels (risk mitigation, L81) | **PASS** | 8 achievements, level 1–5 pace, streaks; unit-tested. |

### 4.2 Business model (BM)

| ID | Requirement (source) | Status | Evidence |
|---|---|---|---|
| BM-01 | Three-sided design: child, parent, clinician (L35, L24–28) | **PASS** | Roles parent, child, clinician and admin; e2e "role separation in the interface"; `test_clinician_read_only_and_admin_separation`. |
| BM-02 | Subscription flow Basic / Premium / Clinic as a working prototype (L20, L121) | **PARTIAL** | `GET/POST/DELETE /api/subscription` plus the Plans page: choose, simulated decline (402) and cancel all work (e2e plus `test_simulated_plans_export_and_erasure`). |
| BM-03 | BMC pricing: Basic $9.99, Premium $19.99, Clinic ~$49 per month (L107–109) | **FAIL** | `pages/Plans.tsx:7–34` shows "Free", "€6 / mo" and "Custom". This contradicts the proposal, including the currency. |
| BM-04 | Starter Kit information page (L110, L121) | **FAIL** | Absent: no "Starter" string anywhere in `frontend/src`. |
| BM-05 | Payment provider test mode, e.g. Stripe sandbox (L62, L121) | **PARTIAL** | The flow is simulated in-house (`routers/family.py change_plan`). No provider integration. |
| BM-06 | Premium-only AI features and plan entitlements (L108, L120) | **FAIL** | The plan value is stored but never checked. All features are available on every plan. The profile cap (5) is the same for all plans, although the Plans page sells "Up to five profiles" as Premium. |
| BM-07 | Clinic plan: multi-patient access and management (L109) | **PARTIAL** | Multi-family read access through memberships exists. Management does not (FR-17). The Plans page claims a "Clinician caseload view" that **does not exist**, which is misleading. |

### 4.3 Technology stack (ST)

| ID | Requirement (source) | Status | Evidence and justification |
|---|---|---|---|
| ST-01 | Canvas/Phaser game library plus a frontend framework (L58) | **PASS** | Phaser 3.90 and React 19 (`frontend/package.json`). |
| ST-02 | Supabase for auth, database and storage (L59) | **PARTIAL** (justified deviation) | FastAPI and PostgreSQL provide the auth and database capabilities, with forced RLS (`migrations/versions/0003_training_settings.py`). The proposal text must be updated. |
| ST-03 | AWS Lightsail hosting (L60) | **FAIL** | Not deployed. Blocked by budget and account decisions. |
| ST-04 | OpenAI API (L61) | **FAIL** | Not integrated (see FR-18). |
| ST-05 | GitHub version control (L64) | **PASS** | `origin/engineering/hardening` pushed. `.github/workflows/verify.yml` exists; a run has not been observed. |

### 4.4 Non-functional and technical quality (NF, TQ)

| ID | Requirement (source) | Status | Evidence |
|---|---|---|---|
| NF-01 | Responsive on desktop, laptop and tablet (L115) | **PASS** | No horizontal overflow at 1440×1000 and 390×844 (e2e), and at 768×1024 and 1024×768 on the dashboard, games, settings and plans pages, in all 3 engines (probe). |
| NF-02 | Works in browsers (L115) | **PASS** | Chromium, Firefox and WebKit (headless): login, dashboard, three games rendered with WebGL2; zero page errors. Real Safari, iPad and Android devices were not tested. |
| NF-03 | Page load under 3 s (L137) | **PARTIAL** | Cold load of `/` is 0.39–1.50 s in all engines. **Firefox:** login-to-charts took 3.4 to 3.5 s, and the first game launch took 10.8 s and 11.3 s on two runs (Chromium 1.3–2.8 s, WebKit 1.4–3.6 s). These are headless local measurements; production is unmeasured. |
| NF-04 | Accessibility (not stated in the proposal; asked for by the audit brief) | **PASS** (automated scope) | axe WCAG 2 A/AA, with no serious or critical findings on 7 screens; keyboard play. No manual screen-reader audit. Canvas games are visual by nature. |
| TQ-01 | Reproducible builds | **PASS** | Pinned lockfiles; `npm ci`; SHA-256-verified models. |
| TQ-02 | Lint, format and types | **PASS** | §3. |
| TQ-03 | Backend tests | **PASS** | 43 passed. |
| TQ-04 | Frontend unit tests | **PASS** | 18 passed. |
| TQ-05 | End-to-end tests | **PASS** | 7 passed. |
| TQ-06 | CI pipeline defined | **PASS** | `verify.yml`. |
| TQ-07 | CI executed on GitHub | **UNVERIFIED** | Run status not visible (`gh` CLI not installed). |
| TQ-08 | Measurement integrity | **PARTIAL** | Hits and attempts are reported by the client. The server bounds them (`schemas.py` consistency checks; `test_invalid_results_rejected`) but cannot prove them. |
| TQ-09 | Observability | **PARTIAL** | JSON request logs and `/api/metrics`, but counters are per worker process and there is no uptime monitoring. |

### 4.5 Security and privacy (SP)

| ID | Requirement (source) | Status | Evidence |
|---|---|---|---|
| SP-01 | Access control (L139) | **PASS** | Forced RLS and RBAC; `test_cross_family_http_and_database`, `test_rls_rejects_clinician_writes_and_other_tenant_inserts`, `test_training_tables_enforce_rls`. |
| SP-02 | Data minimisation (L84, L129) | **PASS** | No names, birth dates or e-mail addresses; fixed nicknames; camera data stays on the device and only aggregates are stored, gated by permission (`test_engagement_requires_parent_camera_permission`). |
| SP-03 | Parental accounts and consent before child data (L84, L88) | **PASS** (software gating) | `test_consent_session_validation_and_idempotency`, `test_revocation_blocks_inflight_save`, `test_child_cannot_change_consent_or_subscribe`. |
| SP-04 | HTTPS (L69, L115, L129) | **FAIL** | Local HTTP only; `SECURE_COOKIES=false`; no TLS configuration (not deployed). |
| SP-05 | Encrypt data (L84) | **PARTIAL** | Passwords use Argon2id and session tokens are stored hashed. There is no encryption in transit (SP-04) and no at-rest encryption of the database volume or of `backups/*.dump`. |
| SP-06 | KVKK/GDPR data-subject rights (L21, L88) | **PASS** (technical) | Export (`GET /api/export`) and full erasure (`test_erasure_removes_training_data`); minimal audit trail. |
| SP-07 | KVKK/GDPR transparency, legal basis and retention (L21, L88) | **PARTIAL** | See FR-21. No retention schedule is enforced, and there is no VERBİS or controller information. |
| SP-09 | Dependency vulnerabilities | **PASS** | npm 0; pip-audit none. |
| SP-10 | Web hardening | **PASS** | CSRF and Origin checks (`test_csrf_and_origin`); CSP without external origins; rate limits (`test_login_rate_limit`); body cap and chunked-request refusal (`test_request_body_cap_and_chunked_bodies`); session expiry (`test_expired_session_is_rejected`). |
| SP-11 | Internal checklist, all items passed (L139) | **FAIL** | The HTTPS item fails (SP-04). |
| SP-12 | Legal compliance assessment for KVKK and GDPR (L88) | **UNVERIFIED** | No legal review. Outside what software tests can show. |

### 4.6 Scientific consistency (SC)

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| SC-01 | Genuine dichoptic separation, not decorative red/blue (L11) | **PASS** | §6.1 pixel classification. |
| SC-02 | Fellow-eye contrast reduction applied correctly (L5) | **PASS** | Measured cyan deviation 115, against the expected 0.50 × 229 = 114.5. |
| SC-03 | Task-critical elements go to the weaker eye (L5) | **PASS** | FR-03. |
| SC-04 | Calibration suits real glasses and screens (L45, L82) | **UNVERIFIED** | Gains exist, but there is no crosstalk measurement with the team's glasses (L66, L97). |
| SC-05 | Bounded, explainable difficulty adaptation | **PASS** | Unit tests in `test_unit.py`; reasons stored in `contrast_changes`. The parameters are engineering defaults, not validated (stated in the UI and in `docs/RESEARCH.md`). |
| SC-06 | Validity of session measurements | **PARTIAL** | The Glow Finder threshold, heatmap and accuracy are game metrics on uncalibrated displays. They are labelled as such, but they are not measurements of vision. |
| SC-07 | No unsupported medical claims in the app (L88) | **PASS** | UI scan: only disclaimers ("Not a medical device and not a treatment", Login.tsx:53; Privacy.tsx:30; Report.tsx:186; Settings.tsx:231). |
| SC-08 | Proposal text consistent with its own ethics section | **PARTIAL** | The proposal calls AmblyPlay "a prescribable, home-based digital therapy platform" (L10) and talks about clinicians who "prescribe" it (L32, L28). That conflicts with L88 (no medical device or efficacy claims). It also says "red-blue" while the app is built for red/cyan. |
| SC-09 | Evidence base cited honestly | **PASS** (repository) | `docs/RESEARCH.md` reports that the largest PEDIG trial found the iPad game was **not as good as** patching, and discusses adherence. The proposal cites the same trial (L150) without stating that result. |
| SC-10 | Expert review of game mechanics and colour settings (L50) | **UNVERIFIED** | No evidence of a clinician interview. |

### 4.7 Deployment (DR) and ethics/process (EP)

| ID | Requirement (source) | Status | Evidence |
|---|---|---|---|
| DR-01 | Own domain name (L22, L68, L113) | **FAIL** | None registered (purchase decision). |
| DR-02 | Deployed to hosting (L46, L69, L113) | **FAIL** | Local Docker only. |
| DR-03 | SSL through Let's Encrypt (L69) | **FAIL** | Not configured. |
| DR-04 | Production database configured (L46) | **FAIL** | Local container only. |
| DR-05 | Containerised, reproducible deployment | **PASS** | `compose.yaml`; `docker compose up --build --wait` healthy. |
| DR-06 | Health checks, migrations, backup and restore | **PASS** | `/api/health`, `/api/ready`, Alembic job; `scripts/backup.ps1` and `restore-test.ps1`; a real pre-migration dump exists. |
| DR-07 | 99 % uptime monitoring (L137) | **FAIL** | No monitor configured. |
| DR-08 | No committed secrets; setup generates them | **PASS** | `.env` ignored; `scripts/setup.ps1`. |
| DR-09 | Production configuration documented | **PASS** | `docs/OPERATIONS.md`; `deploy/k8s` (kubeconform 9/9 valid). |
| DR-10 | Fit for real users (L22) | **FAIL** | Shared demo password, no sign-up, synthetic-only profile model. |
| EP-01 | Not presented as a certified medical device (L88) | **PASS** | SC-07. |
| EP-02 | Parental consent for child test participants (L51) | **UNVERIFIED** | A study process, not software. Not yet conducted. |
| EP-03 | Real-user evaluation: SUS ≥ 70, completion ≥ 70 %, ≥ 20 survey responses, 2–3 clinicians (L22, L133–136) | **UNVERIFIED** | Not conducted. Completion rate is already instrumented (FR-23). |

### 4.8 Features beyond the proposal (EXTRA)

| Feature | Evidence |
|---|---|
| Two extra games, including a 2-down/1-up contrast staircase (Glow Finder) and smooth pursuit (Comet Tracker) | `game/scenes/`; staircase tests "converges near 71 %" |
| Adaptive fellow-eye contrast, with every change logged with its reason | `services/adaptive.py`; `contrast_changes` table (append-only) |
| On-device MediaPipe session monitor (presence, distance, head turn, auto-pause) and hand control | `frontend/src/vision/`; `tests/monitor.test.ts` |
| Spatial accuracy heatmap, evidence-stating insights, achievements | `analytics.py`; dashboard |
| Server-enforced daily time limit | `sessions.py:45`; `test_daily_play_limit_blocks_new_rounds` |
| Child account with a simplified home | e2e role test |
| Printable session report; JSON export; full erasure | Report page; `GET /api/export` |
| Database-enforced tenant isolation (forced RLS) | migrations 0001–0003 |
| Light and dark themes, PWA shell, WCAG checks in CI | `styles.css`, `public/sw.js`, e2e axe |
| CI/CD, Kubernetes base, backups, metrics | `.github/workflows/verify.yml`, `deploy/k8s`, `scripts/` |

---

## 5. Missing, partial, unverified and broken features

- **Broken:** nothing found broken. All exercised workflows completed and all
  gates pass.
- **Misleading:**
  - The Plans page advertises "Clinician caseload view" (Clinic) and "Up to
    five profiles" (Premium), but neither is plan-specific or exists as
    described (BM-06, BM-07).
  - Prices contradict the proposal (BM-03).
- **Missing (FAIL):** FR-08, FR-17, BM-03, BM-04, BM-06, ST-03, ST-04, SP-04,
  SP-11, DR-01 to DR-04, DR-07 and DR-10.
- **Partial:** FR-10, FR-15, FR-16, FR-18 to FR-23, BM-02, BM-05, BM-07, ST-02,
  NF-03, TQ-08, TQ-09, SP-05, SP-07, SC-06 and SC-08.
- **Unverified:** TQ-07, SP-12, SC-04, SC-10, EP-02 and EP-03.
- **Mock or simulated functionality, deliberately not marked complete:**
  - payments (in-house simulation);
  - "AI" (rules);
  - user accounts (seeded);
  - child identities (fixed synthetic nicknames);
  - play history (`SEED_DEMO_HISTORY` generates synthetic history, used only
    for demos and tests).

---

## 6. Scientific consistency findings

### 6.1 Pixel-level proof of dichoptic separation

The probe screenshotted the live game canvas 2.5 s into a round. It then
classified every pixel against the game background (R, G, B) = (20, 26, 38),
with a tolerance of ±8 per channel. For an ideal red/cyan pair:

- a **red-only** pixel is invisible through the cyan lens (fellow eye in this
  profile);
- a **cyan-only** pixel is invisible through the red lens;
- **binocular** pixels are seen by both eyes;
- **other** pixels would mean the two eyes' images leak into each other.

The profile is Nova Fox, with the amblyopic eye on red and the fellow eye on
cyan at 50 % contrast. These are the Chromium figures. Firefox and WebKit are
within 1 %, with "other" between 0 and 6 pixels.

| Game | Red-only (amblyopic eye) | Cyan-only (fellow eye) | Binocular | Other | Max R deviation | Max G deviation |
|---|---|---|---|---|---|---|
| Star Catcher | 14,932 | 2,156 | 14,710 | **0** | 235 | 115 |
| Orbit Breaker | 41,702 | 28,351 | 14,722 | **1** | 235 | 115 |
| Glow Finder | 216,728 | 0 | 37,102 | **0** | 141 | 0 |

**Conclusion:** the games implement genuine eye-specific rendering. They do not
just use red and blue decoration. The fellow-eye maximum deviation (115) equals
the configured 50 % fellow contrast multiplied by the full range (229). The
amblyopic eye receives full contrast (235).

**Observation (design, needs documenting):** "binocular" frame and grid
elements are also scaled by the channel gains. At low intensity, their green
and blue deviation falls inside the tolerance, so they are effectively seen
mainly by the amblyopic eye. This is what most of Glow Finder's red-only area
is: the dim tile grid at 6 % intensity. It is consistent with contrast
rebalancing, but `docs/ARCHITECTURE.md` describes these elements as "seen by
both eyes", which is only approximately true at low intensity.

### 6.2 Other findings

1. **Calibration** is a subjective glasses check. No photometric crosstalk
   measurement has been made with the actual glasses (UNVERIFIED, SC-04).
2. **Adaptation parameters** (start 0.30, +0.10 / −0.05, 80 % / 50 %
   thresholds) are labelled engineering defaults in the UI and in the docs.
   This is consistent with L88.
3. **Measurements** describe game play, not vision, and are labelled that way.
4. **The proposal over-claims, relative to its own ethics section.**
   - It uses "prescribable … digital therapy platform" (L10), "prescribers"
     (L28) and "they can prescribe" (L32).
   - It cites PEDIG 2016 (L150) without saying that the binocular game was not
     as good as patching in that trial.
   - The app itself makes no such claim.

---

## 7. Security and privacy findings

| Severity | Finding |
|---|---|
| High (for any real deployment) | No HTTPS, and `SECURE_COOKIES=false` locally. This is the biggest privacy gap against L69, L129 and L139. |
| High (for real users) | All demo accounts share one generated password. There is no registration, password reset or account recovery. |
| Medium | No encryption at rest. `backups/*.dump` is an unencrypted pg_dump (synthetic data, ignored by Git). |
| Medium | The KVKK/GDPR privacy notice is incomplete: no controller, purpose, legal basis, retention or rights procedure. Integrating OpenAI as proposed would add a cross-border transfer (KVKK Art. 9) that needs explicit consent and disclosure. |
| Low | Game results are reported by the client; within its own profile, an authenticated user can forge scores. |
| Low | `FORWARDED_ALLOW_IPS="*"` is safe only while the API is reachable solely through nginx on the private network. This is documented. |

**Positive findings:**

- forced row-level security, with tests run as the runtime database role;
- Argon2id passwords and hashed session tokens;
- CSRF and exact-Origin checks;
- rate limits that fail closed;
- a request body cap;
- a strict CSP with no third-party origins;
- non-root, read-only containers;
- 0 known dependency vulnerabilities;
- camera processing that stays on the device, with server-side permission
  enforcement.

**Performance note (NF-03).** Load times measured headless on the local
machine:

| Measurement | Chromium | Firefox | WebKit |
|---|---|---|---|
| Cold load of `/` | 394 / 799 ms | 1,500 / 819 ms | 851 / 657 ms |
| Login to dashboard charts | 1.2 / 0.6 s | 3.4 / 3.5 s | 1.2 / 0.8 s |
| First game launch (Phaser chunk and WebGL initialisation) | 1.3 / 2.8 s | **10.8 / 11.3 s** | 3.6 / 1.4 s |

The Firefox launch time may reflect software WebGL in headless mode. It must
be re-measured on real hardware before the proposal's under-3 s target can be
claimed.

---

## 8. Prioritised remediation roadmap

### P0: before submitting the proposal (document only, about 1 day)

1. **Describe the existing prototype accurately.** It currently works locally
   and is not yet deployed; deployment is Phase 5.
2. **Update §4.4.** Replace Supabase with FastAPI and PostgreSQL with
   row-level security, and justify it: database-enforced isolation of
   children's data. Also explain the payment-simulation status.
3. **Choose an AI position:**
   - **(a)** call it "explainable rule-based personalisation" and move the
     OpenAI budget to a later phase or remove it; or
   - **(b)** keep OpenAI, but only on aggregated, non-identifying statistics,
     with parental opt-in and a KVKK cross-border-transfer disclosure.

   Option (a) is lower risk for children's data.
4. **Remove therapy and prescription claims** (L10, L28, L32). Say
   "home-based dichoptic training prototype", and state the PEDIG 2016 result
   honestly.
5. **Make the glasses terminology consistent.** Say "red/cyan (also works with
   red/blue)", and plan the crosstalk test with the purchased glasses.

### P1: code, before any demonstration to evaluators (roughly in order)

1. **Plans:** use the BMC prices ($9.99 / $19.99 / ~$49) and add the Starter
   Kit information page (BM-03, BM-04). Remove the claims on the Plans page
   that are not implemented.
2. **Plan entitlements:** gate insights and reports for Premium and the
   caseload view for Clinic (BM-06).
3. **Clinician caseload:**
   - a table of all assigned patients with last played, minutes this week
     against the plan, completion rate and accuracy trend (FR-15, FR-16);
   - an invite code for a family to link a clinician (FR-17).
4. **Parent registration** with a password policy and minimal fields. Make
   child profile names editable, with validation, and add an explicit
   amblyopic-eye setting (FR-08, FR-10).
5. **Privacy:**
   - a KVKK/GDPR privacy notice;
   - a versioned informed-consent page that records which version the parent
     accepted (FR-21, FR-22, SP-07);
   - a retention policy.
6. **Stripe Checkout in test mode** (BM-05). This needs a free Stripe test
   account, which is a decision for the user.
7. **Anonymous page-load timing** (FR-23), and a fix for the slow first game
   launch in Firefox, such as preloading the Phaser chunk after login (NF-03).

### P2: Phase 5 deployment (needs budget approval)

- Domain, a Lightsail VM, Let's Encrypt and `SECURE_COOKIES=true`.
- Off-host encrypted backups.
- Uptime monitoring, using a free tier.
- A Turkish UI for Turkish families.

### P3: Phase 4 and 6 evaluation

- Crosstalk measurement on 3 or more displays.
- Distance-estimate validation.
- A clinician review of the settings.
- A SUS and usability study under ethics approval and parental consent.

---

## 9. Scoring method

- PASS = 1, PARTIAL = 0.5, FAIL = 0, UNVERIFIED = 0.
- EXTRA items are not scored.
- Each category score is (sum ÷ number of items) × 100.

| Category | Items | Sum | Score |
|---|---|---|---|
| Functional compliance (FR-01 to FR-24) | 24 | 13 PASS + 9 × 0.5 = 17.5 | 72.9 → **73** |
| Technical quality (NF-01 to NF-04, TQ-01 to TQ-09) | 13 | 9 PASS + 3 × 0.5 = 10.5 (TQ-07 UNVERIFIED = 0) | 80.8 → **81** |
| Scientific consistency (SC-01 to SC-10) | 10 | 6 + 2 × 0.5 = 7 | **70** |
| Security and privacy (SP-01 to SP-07, SP-09 to SP-12) | 11 | 6 + 2 × 0.5 = 7 | 63.6 → **64** |
| Business model (BM-01 to BM-07) | 7 | 1 + 3 × 0.5 = 2.5 | 35.7 → **36** |
| Deployment readiness (DR-01 to DR-10) | 10 | 4 | **40** |

**Overall proposal compliance** counts only requirements that trace to a
proposal line. NF-04 and TQ-01 to TQ-09 are quality measures, and SC-05, SC-06,
SC-08, SC-09, SP-09, SP-10 and DR-05, DR-06, DR-08, DR-09 are not proposal
lines.

| Group | Items | Sum |
|---|---|---|
| FR | 24 | 17.5 |
| BM | 7 | 2.5 |
| ST | 5 | 2.5 |
| NF-01 to NF-03 | 3 | 2.5 |
| SC-01, 02, 03, 04, 07, 10 | 6 | 4 |
| SP-01 to SP-07, SP-11, SP-12 | 9 | 5 |
| DR-01 to DR-04, DR-07, DR-10 | 6 | 0 |
| EP-01 to EP-03 | 3 | 1 |
| **Total** | **63** | **35** |

The totals give **35 / 63 = 55.6 %**.

Excluding the 12 items that software cannot satisfy on its own, without
spending money or recruiting people, gives **35 / 51 = 68.6 %**. Every
excluded item scored 0. Those items
are DR-01, 02, 03, 04, 07, 10; ST-03; SC-04; SC-10; SP-12; EP-02 and EP-03.

---

## 10. Definitive assessment

**Does the AmblyPlay application match the TÜBİTAK 2209 proposal? Partly.
About 56 % overall, and about 69 % of what software alone can deliver.**

**It matches, and in places exceeds, the therapeutic core:**

- at least three genuinely dichoptic games, proven at pixel level in three
  browser engines;
- calibration and adjustable colour split, contrast and difficulty;
- parent dashboards with play time, streaks, history and charts;
- parental consent gating;
- data minimisation;
- no medical claims;
- a rigorous engineering foundation, with 68 automated tests passing.

**It does not match the business model, the "AI" promise, the account and
clinician features, or the deployment deliverables.**

**What must be improved before submission:**

1. **Fix the proposal text** (P0). Accurately describe:
   - the existing local prototype;
   - the FastAPI/PostgreSQL stack, in place of Supabase;
   - the rule-based personalisation, or a privacy-safe AI plan;
   - red/cyan glasses.

   Remove the "prescribable therapy" wording and state the PEDIG evidence
   honestly. This is the only step **strictly required** for submission: a
   2209 proposal describes planned work, so it must not overstate what exists.
2. **Before demonstrating the prototype to evaluators** (P1): fix the
   contradictory pricing and add the Starter Kit page, then remove or
   implement the advertised plan features that do not exist. Add parent
   registration, a clinician caseload with adherence-to-plan, and a
   KVKK/GDPR-compliant privacy notice and consent page.
3. **Keep deployment, HTTPS, the domain and user evaluation as Phase 5 and 6
   deliverables**, with the budget the proposal already allocates. They cannot
   honestly be presented as done.
