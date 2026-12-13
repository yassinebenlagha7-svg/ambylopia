# Contributing

## Ground rules

- Use synthetic data only. Never commit `.env`, backups, screenshots that show
  secrets, or downloaded model files.
- Make no clinical claims. Label new adaptive behaviour as experimental until
  evidence exists, and cite sources in `docs/RESEARCH.md`.
- Keep camera processing on the device. New camera-derived fields must be
  aggregates, must have bounds in `schemas.py`, and must be gated by
  `camera_features`.
- Only add a dependency when it clearly earns its place, and check that its
  licence is compatible with MIT (see `THIRD_PARTY_NOTICES.md`).

## Workflow

1. Branch from `main` and write small commits that explain *why*.
2. Database changes need a new Alembic revision. Never edit an applied one. New
   family tables must enable **forced** RLS and add tests in
   `test_integration.py`.
3. Run the quality gates locally before pushing:

```bash
cd backend
ruff check app migrations tests
ruff format --check app migrations tests
mypy app
python -m pytest -q

cd frontend
npm run format:check
npm run lint
npm test
npm run build

bash scripts/e2e-stack.sh up && (cd frontend && npx playwright test)
```

4. UI changes must pass the Playwright axe scans, which treat serious and
   critical violations as failures, and must work at 390 px wide. Update
   screenshots by running the e2e suite.

## Code layout

- `backend/app/services` holds pure functions only. Put rules there, with unit
  tests.
- `frontend/src/game/scenes` holds one file per game. Declare each object's eye
  through `eyeColor()`. Do not hard-code colours.
- `frontend/src/components/ui.tsx` and the CSS variables in `styles.css` form
  the design system. Reuse them rather than adding one-off styles.
