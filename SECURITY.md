# Security policy

AmblyPlay is a synthetic-data research demonstrator. **Do not enter real
children's information.**

## Reporting a vulnerability

Use GitHub's private vulnerability reporting ("Report a vulnerability" on the
Security tab) or contact the repository owner privately. Do not open a public
issue. Never include credentials, `.env` contents, camera images or personal
data in a report.

## Security model

| Control | Implementation | Tested by |
|---|---|---|
| Family isolation | PostgreSQL **forced** row-level security on every family table. The runtime role does not own tables. Identity is set per transaction | `test_integration.py`: cross-family reads and writes, direct SQL as the runtime role |
| Role checks | Endpoint role checks plus database policies. Clinicians can change only calibration and contrast fields | Role tests for settings, consent and erasure; Playwright role separation |
| Authentication | Argon2id (pwdlib). Opaque random session tokens, stored only as hashes. Expiry and logout revocation | Login, expiry and revocation tests |
| CSRF | Per-session token header plus an exact `Origin` check on state-changing requests | Missing or foreign Origin and CSRF tests |
| Abuse limits | Redis counters: 120 API requests/min per client, 10 logins/min per IP and 20 per username. 16 KiB body cap. Fails closed if Redis is down | Rate-limit and body-size tests |
| Input validation | Pydantic `extra="forbid"`, bounded numbers, cross-field checks, database CHECK constraints | Schema and consistency tests |
| Consent | Latest append-only consent gates play and result storage. Camera aggregates are rejected unless the parent allowed camera features | Consent and engagement-permission tests |
| Headers | CSP without external origins (`wasm-unsafe-eval` only for MediaPipe), `frame-ancestors 'none'`, COOP, `nosniff`, a strict referrer policy, and an API `no-store` | Checked with curl against the running stack |
| Proxy | nginx overwrites `X-Forwarded-For`. Only the proxy is trusted. `/api/metrics` is not publicly routed | Checked against the running stack |
| Containers | Non-root API (uid 10001) and nginx-unprivileged. Database and Redis bound to 127.0.0.1 only | `docker compose config` |
| Supply chain | Locked npm and pip dependencies. SHA-256-pinned MediaPipe models. `npm audit` and `pip-audit` in CI | CI |
| Privacy | Camera frames never leave the browser. Erasure removes sessions, consents, settings and contrast history | Erasure tests |

## Known limits

- This is not a penetration test or a certification. The demo accounts share
  one generated password.
- Game results are reported by the client and can be forged by a logged-in
  user, but only for profiles that user is allowed to write.
- Metrics are counted per worker process.

## Before any public deployment

- Remove the demo accounts and add verified identity and recovery.
- Terminate TLS and set `SECURE_COOKIES=true` and the exact HTTPS
  `ALLOWED_ORIGIN`.
- Keep secrets in a secret store.
- Remove database and Redis host ports.
- Add off-host encrypted backups and monitoring with alerts.
- Commission an independent review.
