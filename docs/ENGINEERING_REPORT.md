# Engineering report: AmblyPlay hardening and 2.0 rebuild (December 2026)

Branch `engineering/hardening`. The safety checkpoint is
`checkpoint/pre-hardening-2026-12-13`, which points at the original 2.0 commit
`273f58b`. Every number below comes from commands run on 2026-12-13 on a
Windows 11 laptop with Docker Desktop.

## 1. Audit findings

| # | Finding | Severity | Resolution |
|---|---|---|---|
| 1 | 2.0 backend could not start: 42 undefined names (`F821`), for example `User` used in routers without being imported | Blocker | The 2.0 changes were replaced. The working v1 tree was restored and rebuilt into a modular API |
| 2 | 2.0 frontend did not compile: unbalanced JSX in `App.tsx`, Tailwind classes without Tailwind | Blocker | Frontend rewritten on a token-based design system |
| 3 | `npm ci` failed because `package.json` used `latest` ranges that no longer matched the lockfile | Blocker | Every version pinned; lockfile regenerated; `npm ci` reproducible |
| 4 | `requirements.txt` was compiled for Linux only, so `uvloop` failed to build on Windows | High | Universal lock (`uv pip compile --universal`); dev tools in `requirements-dev.txt` |
| 5 | MinIO in compose (an uncommitted change swapped in a SILO image) that no code used, plus committed `changeme` secrets in the k8s manifests | High | Object store removed; k8s base rewritten without secrets |
| 6 | `webgazer` (GPL-3.0), `recharts` and `vite-plugin-pwa` (which pointed at missing icons) were dependencies but unused | Medium | Removed. The PWA manifest and service worker are hand-written |
| 7 | Rate limits were keyed by the proxy's IP, so every client behind nginx shared one bucket | High | nginx overwrites `X-Forwarded-For`; uvicorn trusts only the proxy |
| 8 | `/api/metrics` was publicly reachable | Medium | nginx returns 404 for it; scraping stays internal |
| 9 | The body-size cap could be bypassed with `Transfer-Encoding: chunked` when the API was reached directly | Low | Chunked bodies rejected (411); tested |
| 10 | The WebGL dichoptic shader did nothing on the Canvas fallback and barely changed contrast on the dark background | High (core feature) | Per-object channel model; unit-tested |
| 11 | Initial migration used `create_all`, so the schema depended on the current models | Medium | Explicit DDL that matches the live schema |
| 12 | Live `.env` had been regenerated and no longer matched the database volume | High (data access) | Secrets recovered from the running configuration, original backed up, volume untouched |
| 13 | Colour contrast below WCAG AA (tertiary text, login eyebrow, heatmap labels, "New" badge), found by axe | Medium | Tokens adjusted; axe scans now run in CI |
| 14 | Docs claimed completed features that did not exist (`PROGRESS.md`, `FINAL_REPORT.md`) | Medium | Replaced by this report and the verified docs |
| 15 | CRLF checkouts broke Prettier | Low | `.gitattributes` normalises to LF |

## 2. Before and after

See the table in [ARCHITECTURE.md](ARCHITECTURE.md#before-and-after-this-engineering-pass).
In short, a non-building 2.0 became a building, tested modular monolith with
the following additions:

- adaptive fellow-eye contrast, with every change explained;
- two new games (five in total);
- an optional on-device session monitor;
- explainable analytics;
- CI that covers static checks, unit, integration, browser, accessibility,
  dependency and manifest validation.

## 3. Features implemented

| Feature | Where | Labelled as |
|---|---|---|
| Per-object dichoptic colour model with per-child calibration gains | `frontend/src/game/dichoptic.ts`, glasses check in Settings | Engineering method |
| Adaptive fellow-eye contrast, manual mode, log of changes with reasons | `services/adaptive.py`, `routers/sessions.py`, migration 0003 | Experimental, engineering defaults |
| Glow Finder: 2-down/1-up contrast staircase | `game/scenes/GlowFinder.ts`, `game/staircase.ts` | Game metric, not a vision test |
| Comet Tracker: smooth pursuit with fellow-eye decoys | `game/scenes/CometTracker.ts` | — |
| Session monitor: presence, iris-based distance, head turn, auto-pause | `frontend/src/vision/monitor*.ts` | On-device, opt-in, aggregates only |
| Spatial accuracy heatmap (4×3) | `game/heatmap.ts`, `charts/Charts.tsx` | Describes play only |
| Insights that state their evidence, 8 achievements, streaks, suggested pace | `services/analytics.py`, Dashboard | — |
| Daily time limit (server-enforced) | `routers/sessions.py` | — |
| Role-specific settings (clinician: calibration and contrast only) | `routers/profiles.py`, RLS policies | — |
| Printable session report, data export, erasure of all training data | Report page, `routers/family.py` | — |
| Light, dark and system themes, responsive drawer, PWA shell | `styles.css`, `App.tsx`, `public/` | — |
| Kubernetes kustomize base | `deploy/k8s` | Validated, not deployed |

## 4. Test results

| Suite | Command | Result |
|---|---|---|
| Backend lint and format | `ruff check` / `ruff format --check` | Clean |
| Backend types | `mypy app` | Clean (20 files) |
| Backend tests (real PostgreSQL 17 and Redis, separate `amblyplay_test` database) | `pytest -q` | **43 passed**: 22 unit, 21 integration. These cover RLS from the runtime role, cross-family isolation, CSRF/Origin, rate limits, body cap, session expiry, consent gates, adaptive contrast, camera permission, daily limit and erasure |
| Frontend format, lint, types | `prettier --check`, `eslint`, `tsc` | Clean |
| Frontend unit | `vitest run` | **18 passed** (dichoptic colour model, staircase, heatmap, monitor maths, API catalogue) |
| Browser end-to-end (Chromium, fresh seeded stack) | `playwright test` | **7 passed** (all five games, every role, settings, consent, erasure, report, plans, export, mobile at 390 px) with **0 serious or critical axe violations** and **0 console errors** |
| Dependency audit | `npm audit`, `pip-audit` | 0 known vulnerabilities |
| Kubernetes manifests | `kubectl kustomize` + `kubeconform -strict` | 9 of 9 valid |
| Docker deployment | `docker compose up --build --wait` | All services healthy. The existing database was migrated to 0003 with its rows preserved |

One warning remains: FastAPI's `TestClient` emits a Starlette deprecation
warning about `httpx`. It is upstream and harmless.

Not tested automatically:

- camera features with a real webcam (they need hardware and a person);
- hand control;
- physical red/cyan separation on real glasses;
- load beyond a single client.

## 5. Performance measurements

Frontend production bundle (`vite build`):

| Chunk | Size | gzip | Loaded |
|---|---|---|---|
| App (`index`) | 288.7 kB | 89.9 kB | Always |
| CSS | 19.1 kB | 5.0 kB | Always |
| GamePlayer | 22.5 kB | 8.3 kB | When a game opens |
| Phaser | 1,194 kB | 318 kB | When a game opens |
| MediaPipe vision | 153.5 kB | 45.2 kB | Only if camera features are used, plus models of 3.8 MB (face) and 7.8 MB (hand) |

API latency comes from the local Docker stack, with one client and sequential
requests after warm-up. There are 25 requests per endpoint because the 120/min
limiter correctly stopped a 100-request run with 429.

| Endpoint | p50 | p95 (≈) | Response |
|---|---|---|---|
| `GET /api/health` | 3.3 ms | 4.7 ms | 47 B |
| `GET /api/profiles` | 8.8 ms | 11.6 ms | 99 B |
| `GET /api/profiles/{id}/analytics` | 15.4 ms | 18.8 ms | 10.4 kB |
| `GET /api/profiles/{id}/settings` | 10.6 ms | 16.4 ms | 202 B |

These figures show that a dashboard load is cheap. They are not a capacity
test.

## 6. Security improvements

See [SECURITY.md](../SECURITY.md) for the full control table. New in this pass:

- per-client rate limiting behind the proxy;
- metrics hidden from the public;
- the chunked-body cap bypass closed;
- forced RLS on the new training tables, with `contrast_changes` append-only
  (no `UPDATE` grant);
- server-side rejection of camera aggregates without parent permission;
- clinician field allow-list;
- CSP with no third-party origins, plus COOP;
- secrets removed from manifests;
- `.env.*` ignored;
- `pip-audit` and kubeconform in CI.

## 7. Open source

The repositories evaluated, with their licences and the decisions taken, are
listed in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md#repositories-evaluated).

- **Integrated:** MediaPipe tasks-vision (Apache-2.0, with its LICENSE and
  NOTICE now shipped) and Phaser (MIT).
- **Patterns adopted:** structure from the FastAPI full-stack template.
- **Deliberately not used:** WebGazer and the amblyopia games found, all
  GPL-3.0.
- **No source code was copied.**

## 8. Data preservation

- A backup was taken before migration 0003:
  `backups/amblyplay-pre-0003-20261213-044132.dump` (ignored by Git).
- The `amblyplay_pgdata` volume was never removed.
- Browser tests run in a separate compose project (`amblyplay-e2e`) with its
  own volume.
- Backend tests use a separate `amblyplay_test` database.

## 9. Remaining limitations

- No internationalisation yet. 2.0 had unused locale files (en/tr/fr/ar) for a
  UI that no longer exists; they remain on the checkpoint branch.
- The daily limit uses UTC days.
- Prometheus counters are per worker process.
- The Phaser chunk is large, but it loads only when a game opens.
- Distance estimation assumes an average iris and a 60° camera field of view.
- Game results are reported by the client.
- There is no clinical validation; see [RESEARCH.md](RESEARCH.md).
- The branch has not been pushed. `origin/main` still holds the v1 commit.

## 10. Deployment

- **Local and single-host:** see the [README](../README.md#quick-start) and
  [OPERATIONS.md](OPERATIONS.md).
- **Cluster:** `deploy/k8s` together with managed PostgreSQL and Redis
  ([OPERATIONS.md](OPERATIONS.md#kubernetes-base-provided-not-deployed)).

Nothing was provisioned or purchased.
