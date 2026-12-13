# Operations

## Local deployment

1. Run `scripts/setup.ps1` once. It writes random database and demo passwords to
   the ignored `.env` and leaves an existing `.env` untouched.
2. Run `cd frontend; npm ci; node scripts/prepare-assets.mjs` once if you want
   local development. The Docker image runs the same steps itself.
3. Run `docker compose up --build -d --wait`.

The `migrate` job applies forward-only Alembic migrations as the owner role. It
then creates the synthetic accounts if they are missing, and does nothing on an
existing database. Open <http://localhost:8080> and sign in with `DEMO_PASSWORD`
from `.env`. Never paste that password into an issue, a chat or a screenshot.

The accounts are `demo-parent`, `demo-child`, `demo-clinician`, `demo-admin` and
`demo-other-parent`. Consent starts disabled, so grant it in Profiles before
playing. To get two weeks of synthetic play history, set `SEED_DEMO_HISTORY=true`
before the first `up` on an empty volume.

| Variable (compose) | Default | Purpose |
|---|---|---|
| `WEB_PORT`, `DB_PORT`, `REDIS_PORT` | 8080, 55439, 56379 | Host ports (all bound to 127.0.0.1). If you change `DB_PORT` or `REDIS_PORT`, update the URLs in `.env` to match |
| `WEB_CONCURRENCY` | 2 | Uvicorn worker processes |
| `SEED_DEMO_HISTORY` | false | Add synthetic history on a fresh database |
| `ALLOWED_ORIGIN`, `SECURE_COOKIES` | from `.env` | Exact browser origin; set `true` behind HTTPS |

**Health and metrics.**

- `GET /api/health` reports that the process is alive.
- `GET /api/ready` checks PostgreSQL and Redis.
- `GET /api/metrics` returns Prometheus text (request counts and latency by
  route template). nginx does not route it publicly. Scrape it from inside the
  Docker network. Counters are per worker process.
- `docker compose logs api` prints one JSON line per request, with the request
  ID, route, status and duration.

`docker compose stop` stops the app and keeps its data. **Never run `down -v`
on a project whose data you want to keep.**

### Disposable test stack

`bash scripts/e2e-stack.sh up` starts a separate Compose project
(`amblyplay-e2e`) with its own volume and ports (web 8181), seeded with
synthetic history. Each `up` resets it. `bash scripts/e2e-stack.sh down`
removes only that project's volume. `scripts/e2e-rebuild-web.sh` rebuilds only
its web image. Backend tests create and use a separate `amblyplay_test`
database. They refuse to run against any database whose name does not end in
`_test`.

## Backup and recovery

Run `scripts/backup.ps1`. Archives go under ignored `backups/`. Protect this folder like application data. The script uses pg_dump custom format and avoids binary PowerShell redirection. Store an encrypted copy off-host if operating beyond a local demo; no external storage is configured or purchased.

Run `scripts/restore-test.ps1 -BackupPath <archive.dump>`. It creates a timestamped recovery database and restores there without replacing the active database. Inspect counts, migration version, and access policies before any separately approved cutover. Measure actual recovery time; no recovery SLA is claimed. Keep the associated role/bootstrap configuration and environment secrets separately, because pg_dump is not a cluster-role backup.

Suggested demo retention: keep the last seven daily local backups, review erasure requests before reuse, and periodically test restore. Cleanup remains an explicit operator action, not an automatic deletion of persistent data.

## Public deployment preparation (not provisioned)

Use the same images on an already-authorized host. Supply secrets through a secret store or protected environment, terminate TLS, set `ALLOWED_ORIGIN` to the exact HTTPS origin, and set `SECURE_COOKIES=true`. Keep PostgreSQL/Redis private; remove their host ports. The API trusts `X-Forwarded-For` from `FORWARDED_ALLOW_IPS` (`*` inside the private compose network). Restrict it to the proxy address when the API network is shared. Configure resource limits, Docker log rotation, host monitoring, certificate renewal, backup scheduling and an alert destination. Never expose seeded shared demo credentials on a public real-user service.

The repository intentionally does not provision cloud resources, purchase domains or make availability/clinical claims. A single Compose host is not highly available. A future HA deployment requires multiple API replicas behind a health-aware proxy, managed or replicated PostgreSQL/Redis, off-host backups, failure drills, and budget/operational approval.

## Privacy and security operations

No patient data, email addresses, dates of birth, camera recordings or landmarks belong in this demonstrator. Keep request body logging off. Audit events contain action names and synthetic identifiers only. Separate the migration owner's credentials from API credentials. Rotate secrets by explicitly changing database roles and reseeding/resetting synthetic accounts under operator control; editing `.env` alone does not rotate existing database passwords.

The data model supports multiple clinician-family assignments but assignment provisioning is an operator task. No clinician self-enrollment, real parental identity verification, password reset email, billing integration or clinical workflow is implemented.

## Kubernetes (base provided, not deployed)

`deploy/k8s` is a kustomize base with these objects:

- the namespace, with the `restricted` Pod Security level;
- the migration `Job`;
- the `api` and `web` Deployments with probes, a non-root read-only root
  filesystem, no capabilities and resource requests and limits;
- Services, a PodDisruptionBudget, and a TLS `Ingress`.

CI renders it with `kubectl kustomize` and validates it with kubeconform
(`-strict`). It deliberately leaves out PostgreSQL, Redis and Secrets. Use
managed services, create the roles as in `infra/init-db.sh`, and provide a
Secret `amblyplay-secrets` (`DATABASE_URL`, `MIGRATION_DATABASE_URL`,
`REDIS_URL`, `DEMO_PASSWORD`) from your secret store. Run the migrate Job before
each API rollout. Set the image names and tags with `kustomize edit set image`.
Before running more than one API replica, restrict `FORWARDED_ALLOW_IPS` to the
ingress controller's address range.
