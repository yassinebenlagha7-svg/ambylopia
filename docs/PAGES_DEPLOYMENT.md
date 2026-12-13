# AmblyPlay on GitHub Pages: deployment guide

AmblyPlay ships in two editions built from the same React code:

| Edition | Backend | Where data lives | Use for |
|---|---|---|---|
| **Static (GitHub Pages)** | In-browser backend, `frontend/src/local/` | The visitor's own browser (`localStorage`) | Public demo, usability study on study devices, TÜBİTAK evaluation |
| **Full stack (Docker)** | FastAPI + PostgreSQL + Redis, `backend/` | Server database | Multi-device accounts, real clinic use (see `OPERATIONS.md`) |

The build flag `VITE_BACKEND=local` selects the static edition. `api()` in
`frontend/src/api.ts` then sends each request to `handle()` in
`frontend/src/local/server.ts` instead of `fetch("/api/…")`. Pages, games
and charts are the same in both editions.

## Live address

`https://yassinebenlagha7-svg.github.io/ambylopia/`

## One-time setup (repository owner)

1. Merge `feature/github-pages` into `main`.
2. In GitHub, open **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main`, or run **Actions → Deploy static site to GitHub Pages → Run workflow**.

The workflow is `.github/workflows/pages.yml`. It runs format checks, lint and
the unit tests, then builds with `VITE_BACKEND=local` and
`VITE_BASE=/<repository>/`, and deploys `frontend/dist`. No secrets are
needed and nothing paid is enabled.

## Custom domain (optional)

1. Add the domain under **Settings → Pages → Custom domain**, and create the DNS record GitHub shows (a `CNAME` to `yassinebenlagha7-svg.github.io`).
2. Tick **Enforce HTTPS**. GitHub issues the certificate.
3. Change the build so it no longer uses the sub-path: in `pages.yml`, set `VITE_BASE=/`.

## Build locally

```powershell
cd frontend
npm ci
node scripts/prepare-assets.mjs
$env:VITE_BACKEND="local"; $env:VITE_BASE="/ambylopia/"; npm run build
New-Item -ItemType Directory -Force ..\.pages-preview | Out-Null
Copy-Item -Recurse -Force dist ..\.pages-preview\ambylopia
python -m http.server 4173 --bind 127.0.0.1 --directory ..\.pages-preview
```

Then open `http://127.0.0.1:4173/ambylopia/`. In Git Bash, prefix the build
with `MSYS_NO_PATHCONV=1`, or Bash rewrites `/ambylopia/` into a Windows path.

## Monitoring

- **Page load:** each visit records the navigation timing and largest
  contentful paint to `/perf` (stored locally). The Evaluation page shows the
  median and 95th percentile against the 3-second target.
- **Uptime:** `.github/workflows/uptime.yml` requests the live site every
  hour and fails when it is not served. The workflow's run history is the
  availability record for the 99% target. Availability is measured from that
  history; the page itself cannot measure it.
- **Errors:** failures are shown to the user in plain language. There is no
  external error tracker on the static site, because it would send visitor
  data to a third party.

## Backup and recovery

There is no server, so there is nothing to back up centrally. Each family can
download all its data as JSON from **Privacy → Export my data**. The build
itself is reproducible from the repository, and GitHub keeps every
deployment, so a bad release is rolled back by re-running the workflow on an
earlier commit.

## Limits of the static edition

These are consequences of having no server, not oversights:

- Accounts exist only in the browser where they were created. A clinician and
  a family must use the **same browser profile** for the invite-code link to
  work (for example a study tablet). Cross-device sharing needs the Docker
  edition.
- Rules such as consent, roles and plan limits are enforced by code that runs
  in the visitor's browser. They keep the app honest and are fully tested,
  but someone who edits their own browser storage can change their own data.
  This does not expose anyone else's data, because nothing is shared.
- No password recovery: there is no e-mail or server. A forgotten password
  means erasing the device data and starting again.
- `frame-ancestors` and other HTTP security headers cannot be set from a
  page on GitHub Pages; a `<meta>` Content-Security-Policy is used instead.
- Payments are sandbox simulations only. No card fields exist and no
  payment provider is contacted.
- The offline service worker may not register inside some embedded
  browsers (it did not in the desktop app's preview pane during testing);
  the site works without it.
