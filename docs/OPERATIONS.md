# Operations

## Local deployment

Run `scripts/setup.ps1` once. It creates random database and demonstration passwords in ignored `.env` and preserves an existing file. Run `docker compose up --build -d`. The migration job applies forward-only Alembic migrations and idempotently creates synthetic accounts. Open http://localhost:8080. Obtain `DEMO_PASSWORD` from your local `.env`; never paste it in an issue, chat, screenshot or public document.

The accounts are `demo-parent`, `demo-child`, `demo-clinician`, `demo-admin`, and `demo-other-parent`. All use the generated demo password. Parent consent starts disabled. Enable it for an imaginary profile before playing. No default fixed passwords are committed. Demo profile erasure is intentionally irreversible in the UI; erasing Nova Fox also disables demo-child.

`docker compose ps` shows service status. `docker compose logs --tail 100 api` shows request IDs and timings. `GET /api/health` is process health; `GET /api/ready` checks PostgreSQL and Redis. `docker compose stop` stops the app while preserving its volume. Do not use `down -v` on data you want to keep.

PostgreSQL listens locally on 55439; Redis on 56379; web on 8080. The API is private to Docker networking. Change mappings if occupied; do not stop unrelated services. Setup and application configuration must agree if changing ports.

## Backup and recovery

Run `scripts/backup.ps1`. Archives go under ignored `backups/`. Protect this folder like application data. The script uses pg_dump custom format and avoids binary PowerShell redirection. Store an encrypted copy off-host if operating beyond a local demo; no external storage is configured or purchased.

Run `scripts/restore-test.ps1 -BackupPath <archive.dump>`. It creates a timestamped recovery database and restores there without replacing the active database. Inspect counts, migration version, and access policies before any separately approved cutover. Measure actual recovery time; no recovery SLA is claimed. Keep the associated role/bootstrap configuration and environment secrets separately, because pg_dump is not a cluster-role backup.

Suggested demo retention: keep the last seven daily local backups, review erasure requests before reuse, and periodically test restore. Cleanup remains an explicit operator action, not an automatic deletion of persistent data.

## Public deployment preparation (not provisioned)

Use the same images on an already-authorized host. Supply secrets through a secret store or protected environment, terminate TLS, set `ALLOWED_ORIGIN` to the exact HTTPS origin, and set `SECURE_COOKIES=true`. Keep PostgreSQL/Redis private; remove their host ports. Set a trusted-proxy client-IP strategy before serving multiple users. Configure resource limits, Docker log rotation, host monitoring, certificate renewal, backup scheduling and an alert destination. Never expose seeded shared demo credentials on a public real-user service.

The repository intentionally does not provision cloud resources, purchase domains or make availability/clinical claims. A single Compose host is not highly available. A future HA deployment requires multiple API replicas behind a health-aware proxy, managed or replicated PostgreSQL/Redis, off-host backups, failure drills, and budget/operational approval.

## Privacy and security operations

No patient data, email addresses, dates of birth, camera recordings or landmarks belong in this demonstrator. Keep request body logging off. Audit events contain action names and synthetic identifiers only. Separate the migration owner's credentials from API credentials. Rotate secrets by explicitly changing database roles and reseeding/resetting synthetic accounts under operator control; editing `.env` alone does not rotate existing database passwords.

The data model supports multiple clinician-family assignments but assignment provisioning is an operator task. No clinician self-enrollment, real parental identity verification, password reset email, billing integration or clinical workflow is implemented.
