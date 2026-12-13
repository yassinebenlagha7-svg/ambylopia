# AmblyPlay

**Binocular play, measured.** AmblyPlay is a research demonstrator for
dichoptic game-based training for amblyopia. Children play short games
through red/cyan glasses. Each game object is drawn so that only one eye can see
it, and the contrast shown to the stronger (fellow) eye adapts to in-game
performance. Parents and clinicians see transparent, explainable progress
dashboards.

> **Not a medical device.** AmblyPlay uses synthetic accounts and data only.
> It does not diagnose, treat or measure vision, and its adaptation rules are
> engineering defaults, not a validated prescription. See
> [docs/RESEARCH.md](docs/RESEARCH.md) for the evidence base and its limits.

| Parent dashboard | Dichoptic game |
|---|---|
| ![Parent dashboard with accuracy and contrast charts, heatmap and achievements](docs/screenshots/dashboard-light.png) | ![Glow Finder game frame: red target visible to one eye, grid to both](docs/screenshots/game-glow-finder.png) |

| Dark theme | Training settings | Child home | Mobile |
|---|---|---|---|
| ![Dark dashboard](docs/screenshots/dashboard-dark.png) | ![Settings](docs/screenshots/settings.png) | ![Child home](docs/screenshots/child-home.png) | ![Mobile](docs/screenshots/dashboard-mobile.png) |

The browser test suite produces these screenshots from the running application.

## What it does

- **Five dichoptic games** (Phaser 3). They are Star Catcher, Orbit Breaker,
  Pattern Pairs, Glow Finder (an adaptive 2-down/1-up contrast staircase) and
  Comet Tracker (smooth pursuit with fellow-eye decoys). Each game decides
  which eye sees each object. A binocular frame keeps both eyes engaged.
- **Adaptive interocular contrast.** After each round the fellow-eye contrast
  rises by 0.10 when accuracy is at least 80% and falls by 0.05 when it is below
  50%, within 0.1–1.0. Every change is stored with a human-readable reason.
  Clinicians or parents can switch to manual contrast. Each child has a red/cyan
  calibration (glasses check) and a daily time limit.
- **On-device session monitor (optional, off by default).** This feature uses
  MediaPipe Face Landmarker in the browser. It checks whether a face is present,
  estimates viewing distance from iris size, measures head turn, and pauses the
  game after 3 s away. No frames leave the device. Only aggregate percentages
  are saved, and only when a parent has enabled camera features.
- **Hand control (optional).** MediaPipe Hand Landmarker for touch-free play.
- **Explainable analytics.** Dashboards show accuracy and contrast trends, a 4×3
  spatial accuracy heatmap, activity, achievements, and insights that each
  state their evidence. There is also a printable session report.
- **Roles enforced in the database.** Parent, child, clinician and admin roles,
  backed by PostgreSQL forced row-level security, CSRF/Origin checks, Argon2id
  and rate limits.
- **Product quality.** Selected light and dark themes, responsive layouts,
  keyboard play, WCAG 2 AA scans in CI, and an installable PWA shell.

## Try it online

**<https://yassinebenlagha7-svg.github.io/ambylopia/>**: the browser-only
edition on GitHub Pages. Choose a demo role (parent, child, clinician or
research team) or create your own account. Everything runs in your browser and
is stored only there; nothing is sent to a server. It includes the full
proposal feature set: games and calibration, family and clinician dashboards
with adherence, the coach report, Basic/Premium/Clinic plans and the Starter
Kit (sandbox payments only), consent and privacy tools, and the TÜBİTAK
evaluation questionnaires. See [docs/PAGES_DEPLOYMENT.md](docs/PAGES_DEPLOYMENT.md)
for how it is built and what a static site cannot do.

## Quick start (full stack)

Requirements: Docker with Compose, PowerShell (Windows or `pwsh`), and Node 22+
for local development.

```powershell
./scripts/setup.ps1                 # creates .env with random secrets (keeps an existing one)
cd frontend; npm ci; node scripts/prepare-assets.mjs; cd ..
docker compose up --build -d --wait
```

Open <http://localhost:8080>. The accounts are `demo-parent`, `demo-child`,
`demo-clinician`, `demo-admin` and `demo-other-parent`. The password is
`DEMO_PASSWORD` in your local `.env`. Never share it. To start with two weeks
of synthetic play history, set `SEED_DEMO_HISTORY=true` before the first
`up` on an empty database.

API reference (OpenAPI): <http://localhost:8080/api/docs>.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React 19 UI<br/>dashboards, settings] --> Games[Phaser 3 dichoptic games]
    Cam[(Webcam, optional)] --> MP[MediaPipe tasks-vision<br/>face & hand landmarks<br/>in-memory only]
    MP -- aggregates --> Games
  end
  Browser -- same origin --> Nginx[nginx-unprivileged<br/>static assets, CSP, proxy]
  Nginx --> API[FastAPI<br/>routers + pure services]
  API --> PG[(PostgreSQL 17<br/>forced RLS)]
  API --> Redis[(Redis 7<br/>rate limits)]
  Migrate[Alembic migrate + seed] --> PG
```

The full description is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Development and tests

```bash
# backend (Python 3.12)
cd backend && uv venv && uv pip install -r requirements-dev.txt
ruff check app migrations tests && ruff format --check app migrations tests && mypy app
python -m pytest -q          # needs the compose stack; uses a separate amblyplay_test database

# frontend
cd frontend && npm run format:check && npm run lint && npm test && npm run build

# browser tests on a disposable, seeded stack (separate project, volume and ports)
bash scripts/e2e-stack.sh up && (cd frontend && npx playwright test) && bash scripts/e2e-stack.sh down
```

GitHub Actions ([verify.yml](.github/workflows/verify.yml)) runs all of the above
plus `npm audit` and `pip-audit`.

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, data model, authorization, dichoptic rendering |
| [docs/RESEARCH.md](docs/RESEARCH.md) | Scientific motivation, methods, limitations, evaluation plan, references |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Deployment, configuration, backups, monitoring |
| [docs/ENGINEERING_REPORT.md](docs/ENGINEERING_REPORT.md) | Audit findings, changes, test results, measurements, limitations |
| [docs/PAGES_DEPLOYMENT.md](docs/PAGES_DEPLOYMENT.md) | GitHub Pages edition: setup, custom domain, monitoring, limits |
| [docs/PAGES_BACKEND.md](docs/PAGES_BACKEND.md) | In-browser backend: routes, stored data, personalisation |
| [docs/PAGES_TRACEABILITY.md](docs/PAGES_TRACEABILITY.md) | Proposal requirements mapped to code and tests; deviations |
| [docs/PAGES_SECURITY.md](docs/PAGES_SECURITY.md) | Security and GDPR/KVKK audit of the static edition |
| [SECURITY.md](SECURITY.md) | Security model and vulnerability reporting |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Workflow and quality gates |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | Licences of dependencies and models; repositories evaluated |

## Roadmap

1. Internationalisation (English and Turkish) with externalised strings.
2. Per-user time zones for the daily limit, which currently uses UTC days.
3. Recalibration reminders and a viewing-distance calibration step that uses a
   card of known size, so it does not rely on the average iris size.
4. Shared metrics storage (Prometheus scrape of each worker, or OpenTelemetry).
5. Deploy the validated Kubernetes base (`deploy/k8s`) once a hosting target is chosen.
6. A usability and feasibility study under ethics approval. See the evaluation
   plan in [docs/RESEARCH.md](docs/RESEARCH.md).
7. Port the features first built for the GitHub Pages edition (plans and
   entitlements, practice plans and adherence, coach report, invite codes and
   caseload, versioned consent, questionnaires) to the FastAPI backend, so the
   Docker edition has them with server-side enforcement.

## Licence

MIT; see [LICENSE](LICENSE). Third-party components keep their own licences
([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).
