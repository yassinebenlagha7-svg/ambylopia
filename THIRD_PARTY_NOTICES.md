# Third-party notices

AmblyPlay is MIT-licensed. No source code was copied from other repositories.
The components below are used as dependencies under their own licences. All
versions are locked in `frontend/package-lock.json` and
`backend/requirements.txt`.

## Shipped in the browser

| Component | Version | Licence | Use |
|---|---|---|---|
| React, React DOM, scheduler | 19.3.1 / 0.28.0 | MIT | UI |
| Phaser | 3.90.0 (+ eventemitter3, MIT) | MIT | Game engine |
| @mediapipe/tasks-vision (JS + WASM runtime) | 1.3.0 | Apache-2.0 | On-device face and hand landmarks |
| MediaPipe Face Landmarker and Hand Landmarker models (`.task`) | float16 v1, SHA-256 pinned in `frontend/scripts/prepare-assets.mjs` | Apache-2.0 (Google; see the model cards linked from the MediaPipe documentation) | Downloaded at build time from Google's storage and self-hosted; not committed |
| lucide-react | 1.90.0 | ISC | Icons |

The Apache-2.0 licence requires the licence and NOTICE to accompany
redistributed copies. `prepare-assets.mjs` copies both next to the served
runtime, as `/models/MEDIAPIPE_LICENSE.txt` and `/models/MEDIAPIPE_NOTICE.txt`.

## Server side

| Component | Licence |
|---|---|
| FastAPI, Starlette, Pydantic, pydantic-settings, SQLAlchemy, Alembic, Mako, anyio, redis-py, pwdlib, argon2-cffi, PyYAML, watchfiles, typing-inspection, annotated-types/doc | MIT |
| uvicorn, click, httptools, idna, MarkupSafe, websockets, python-dotenv | BSD-3-Clause (httptools: MIT) |
| uvloop | MIT or Apache-2.0 |
| psycopg / psycopg-binary 3.3 | **LGPL-3.0-only**. Used unmodified as a dynamically imported library, which the LGPL permits from MIT code. A modified psycopg would have to be released under the LGPL |
| opentelemetry-api, tzdata | Apache-2.0 |
| cffi | MIT-0 |
| pycparser | BSD-3-Clause |
| typing-extensions | PSF-2.0 |
| PostgreSQL 17, Redis 7, nginx-unprivileged | PostgreSQL Licence, RSALv2/SSPLv1 (`redis:7-alpine`, 7.4+; used unmodified as a separate internal service, which both licences permit), BSD-2-Clause |

Development-only tools (Vite, TypeScript, ESLint, Prettier, Vitest,
Playwright, axe-core, ruff, mypy, pytest) are not shipped in the images.

## Repositories evaluated

Evaluated in December 2026 using the GitHub API and by reading the source.

| Repository | Licence | Assessment | Outcome |
|---|---|---|---|
| [google-ai-edge/mediapipe](https://github.com/google-ai-edge/mediapipe) | Apache-2.0 | Actively maintained. On-device landmark models, WASM runtime | **Used** (tasks-vision): hand control and session monitor. The iris landmarks support distance estimation (Google Research, 2020) |
| [phaserjs/phaser](https://github.com/phaserjs/phaser) | MIT | Mature, active, widely used | **Used** (3.90). Phaser 4 was deferred, and the engine is isolated behind `createGame()` |
| [brownhci/WebGazer](https://github.com/brownhci/WebGazer) | GPL-3.0 | Research-grade webcam gaze regression that needs click calibration | **Not used.** GPL-3.0 is incompatible with distributing this MIT project, and gaze points are unnecessary for presence, distance and head-turn monitoring. It was listed but unused in the 2.0 `package.json`, and has been removed |
| [fastapi/full-stack-fastapi-template](https://github.com/fastapi/full-stack-fastapi-template) | MIT | Reference architecture (SQLModel, routers, Alembic, Docker, CI) | **Patterns adopted**: routers and dependencies split, separate test database, Compose health checks, CI shape. No code copied, and RLS and session-cookie auth were kept |
| [SadhanaSai/amblyopia-visual-snow-train](https://github.com/SadhanaSai/amblyopia-visual-snow-train) | MIT | Young single-author React app. Adaptive interocular contrast ratio (start 0.3, +0.05 after an improving 3-session trend) and viewing-distance calibration with a reference object, stored in `localStorage` | **Ideas noted, no code used.** It independently confirms the 0.3 starting contrast. Its card-based screen calibration is on the roadmap. Its browser-only storage does not fit a multi-role product |
| [artelydev/twoeyes](https://github.com/artelydev/twoeyes), [rybus/stetrisme](https://github.com/rybus/stetrisme), [ydiazn/figicat](https://github.com/ydiazn/figicat), [gestory/flower](https://github.com/gestory/flower) | GPL-3.0 | Dichoptic and amblyopia game prototypes | Not used, because of the GPL licence |
| [batistan/react-dichoptic-tetris](https://github.com/batistan/react-dichoptic-tetris), [talkincode/SightTraining](https://github.com/talkincode/SightTraining), [clerancebae/AquaVision](https://github.com/clerancebae/AquaVision) | MIT | Small single-game prototypes | Reviewed for game ideas only. AmblyPlay's per-object channel model is more general than what these prototypes use |
| [eacooper/DichopticTOG](https://github.com/eacooper/DichopticTOG) | MIT | Research code and data on dichoptic presentation | Background reading only |
| [yassinebenlagha7-svg/ambylopia](https://github.com/yassinebenlagha7-svg/ambylopia) | (this project) | The remote holds the v1 commit only | Base of this work |
