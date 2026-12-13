# Requirements traceability: TÜBİTAK 2209 proposal → GitHub Pages edition

Source of truth: *AmblyPlay – TÜBİTAK 2209 Project Proposal*. Each row links a
proposal requirement to the code that implements it and the evidence that it
works. "Unit" refers to `frontend/tests/` (run with `npm test`); "Browser"
means it was exercised by hand in a production build served under
`/ambylopia/` on 2026-12-13. Status is one of **Done**, **Partial** (works,
with the stated gap), or **Not in static edition**.

Earlier audit of the full-stack edition: `PROPOSAL_COMPLIANCE_AUDIT.md`.

## 1. Therapeutic games

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| ≥ 3 dichoptic games | 5 Phaser scenes: Star Catcher, Glow Finder, Comet Tracker, Pattern Pairs, Orbit Breaker (`src/game/scenes/`) | Browser: Star Catcher and Orbit Breaker rounds played and saved | Done |
| Eye-specific separation with red/blue glasses | `src/game/dichoptic.ts`: targets in the weaker eye's channel at full contrast, helpers in the fellow eye's channel at reduced contrast; channel follows the weaker eye | Unit: fellow channel swaps when the weaker eye changes | Done |
| Adjustable contrast, colour intensity, weaker eye, difficulty | Training settings (`pages/Settings.tsx`); bounded adaptive contrast (`local/adaptive.ts`) | Unit: adaptive steps and bounds; clinician bounds | Done |
| Interactive calibration | Colour check in `pages/Settings.tsx` | Browser | Done |
| Record duration, accuracy, performance, completion | `POST /sessions/:id/finish` with validation | Unit: result validation, idempotent finish, completion rate | Done |
| Visual safety, no unsupported claims | Daily play limit (the child is told to rest their eyes), pause; "not a medical device" banner on every page; AI clinical-claim filter | Unit: daily limit, AI filter | Done |

## 2. Child experience

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| Levels, achievements, rewards, daily goals | Explorer level (square-root XP curve), 8 achievements, daily goal from the practice plan (`local/analytics.ts`, `pages/Dashboard.tsx`) | Unit: level curve. Browser: child home | Done |
| Game selection and progress visualisation | `pages/Games.tsx`, child home | Browser | Done |
| Accessible, age-appropriate | Keyboard play, skip link, ARIA labels, tables behind every chart, age-band encouragement | Browser; existing axe e2e (`tests/e2e`, Docker edition) | Partial: axe not re-run on the static build |

## 3. Parent dashboard

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| Registration and secure authentication | `POST /auth/register`, PBKDF2-SHA-256 (310k), lockout | Unit: password policy, lockout, hash only stored | Done (device-local) |
| Multiple child profiles | `pages/FamilyProfiles.tsx`; plan limit 2 (Basic) / 5 (Premium) | Unit: profile limit | Done |
| History, play time, streaks | Play journal, today's minutes, streak | Unit: streak; Browser | Done |
| Interactive progress charts | Accuracy, contrast, activity, heat-map, weekly bars, all with table views | Browser | Done |
| Adherence monitoring | 7-day adherence against the plan, 8-week comparison (`analytics.ts`) | Unit: adherence | Done |
| Personalised recommendations | Coach report (`pages/Coach.tsx`) | Unit: coach report; Browser | Done |
| Consent and privacy management | Versioned consent with four statements and history; Privacy centre: export, delete, erase device | Unit: consent rules, export, deletion | Done |

## 4. Clinician dashboard

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| Secure clinician accounts | Clinician registration and role checks | Unit | Done (device-local) |
| Multi-patient management | Caseload sorted by adherence with flags (`pages/Clinic.tsx`), 50 patients on Clinic | Browser: 3 demo patients | Done |
| Progress, adherence, comparisons over time | Caseload columns, weekly comparison per patient | Browser | Done |
| Configurable parameters within safety limits | Clinicians change display parameters and the plan only, within bounds; family limits stay with parents | Unit: clinician bounds | Done |
| Exportable reports | CSV caseload export (Clinic plan); printable report (Premium/Clinic) | Unit: export gated by plan; Browser | Done |
| Explicit parental authorisation | Single-use 7-day invite codes issued by the parent; parent can revoke | Unit: invite, single use, revocation, isolation | Done. Same-device only in the static edition |

## 5. AI personalisation

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| Difficulty, summaries, engagement, progress, encouragement | `local/coach.ts` | Unit | Done |
| Uses actual session data | Built from recorded rounds only; statements cite their numbers | Unit | Done |
| Free deterministic fallback | Algorithmic report is the default | Unit: fallback without key, on error, on unsafe reply | Done |
| Algorithmic vs AI clearly distinguished | Source badge on every report | Browser | Done |
| No fabricated clinical findings | Schema validation, clinical-claim filter, ±1 level bound, anonymous input | Unit | Done |

## 6. Business model

| Requirement | Implementation | Evidence | Status |
|---|---|---|---|
| Basic $9.99, Premium $19.99, Clinic ≈ $49, Starter Kit $5–10 | `src/plans.ts` | Browser: Plans page | Done |
| Subscription management, feature access | `/subscription`, entitlements on every gated route and page | Unit: Premium gating, downgrade relocks; Browser | Done |
| Pricing pages | Public pricing section and Plans page | Browser | Done |
| Sandbox payments only | Simulated success/decline, `SBX-` invoices, no card fields | Unit | Done |

## 7. Evaluation (proposal §7.4)

| Measure | Mechanism | Status |
|---|---|---|
| SUS ≥ 70 | 10-item SUS, Brooke scoring (`pages/Feedback.tsx`, `susScore`) | Instrument done (Unit). No responses collected yet |
| Session completion ≥ 70% | Completed ÷ started rounds, real accounts only | Done. No real data yet |
| Satisfaction ≥ 75% | 6-item family questionnaire | Instrument done. No responses yet |
| Parent and clinician feedback | Both questionnaires, free-text comments | Instrument done |
| Page load < 3 s | Navigation timing + LCP, median and p95 on the Evaluation page | Done. 0.2 s median measured locally; not yet measured on github.io |
| Uptime 99% | Hourly `uptime.yml` workflow | Done once Pages is enabled; no history yet |
| Functional completeness | This document | Done |
| Privacy and security verification | `PAGES_SECURITY.md` | Done |

No survey result, clinical outcome or measured performance is reported in
this repository beyond the local page-load measurement stated above.

## Deviations from the proposal

| Proposal | Static edition | Reason |
|---|---|---|
| Supabase/AWS backend, cross-device accounts | Browser storage | GitHub Pages serves static files only; chosen for a free public demo. The Docker edition keeps the server backend |
| Server-side enforcement of permissions | Enforced in the in-browser backend | No server; see `PAGES_SECURITY.md` for what this does and does not protect |
| New features (plans, adherence, coach, caseload, surveys, consent versions) in the FastAPI backend | Implemented in the static edition only | Porting them to FastAPI is the first roadmap item |
