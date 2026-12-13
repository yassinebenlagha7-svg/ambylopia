# Security Model

## Overview

AmblyPlay 2.0 implements defense-in-depth security appropriate for a local engineering demonstrator. All data is synthetic; no real patient data, PII, or health information is processed.

## Security Layers

### 1. Network Security
- **Localhost-only binding** by default (127.0.0.1:8080, 127.0.0.1:55439, 127.0.0.1:56379)
- **No public exposure** without explicit operator configuration
- **TLS termination** at ingress for production (cert-manager + Let's Encrypt)
- **No external CDN dependencies** for core functionality

### 2. Application Security

#### Authentication
- **Argon2id** password hashing via `pwdlib` (memory-hard, side-channel resistant)
- **Opaque session tokens** (SHA-256 stored server-side, 8-hour expiry, rotation on login)
- **HttpOnly, SameSite=Strict** cookies with `Secure` flag configurable
- **No password reset** or email verification (synthetic demo accounts only)

#### Authorization
- **Role-Based Access Control (RBAC)**: parent, child, clinician, admin
- **Attribute-Based Access Control (ABAC)** via database RLS policies
- **Endpoint-level RBAC** via FastAPI dependencies
- **Child accounts** restricted to designated synthetic profile only

#### Input Validation
- **Pydantic models** with strict validation (`extra="forbid"`)
- **Request size limit**: 16 KB middleware enforcement
- **SQL injection prevention**: SQLAlchemy parameterized queries only
- **XSS prevention**: React auto-escaping, CSP headers

#### CSRF Protection
- **Double-submit cookie pattern**: per-session token in cookie + header
- **Validated on all mutating requests** (POST, PUT, PATCH, DELETE)
- **Origin validation** on login and mutating endpoints

#### Rate Limiting
- **Redis atomic counters** with Lua script
- **Separate limits**: Login 10/min, API 120/min per IP
- **Fail-closed** on Redis errors (returns 503)
- **Per-proxy-peer** (appropriate for local demo; configure trusted proxy for public)

### 3. Database Security

#### Row-Level Security (RLS)
- **Forced RLS** on all family data tables (`FORCE ROW LEVEL SECURITY`)
- **Security-definer helper functions** with fixed search path
- **Runtime role `amblyapp`** cannot bypass RLS (not superuser, not table owner)
- **Migration owner `amblyowner`** separated from runtime role

#### Database Invariants
- **CHECK constraints** on all metrics (hits ≥ 0, attempts ≥ hits, difficulty 1-10, etc.)
- **Foreign keys** with cascading deletes
- **Unique constraints** preventing duplicates
- **Indexes** for query performance

#### Data Minimization
- **Synthetic data only** - no PII, health data, recordings, or biometric landmarks
- **Consent-gated writes** - parent consent required before play/result storage
- **Local-only CV processing** - frames/landmarks never leave browser
- **Audit events** contain only action names and synthetic identifiers

### 4. Container Security

#### Hardening
- **Multi-stage builds** with minimal runtime images
- **Non-root users** (UID 10001) in all containers
- **Read-only root filesystem** for API and web containers
- **Dropped capabilities** (`cap_drop: [ALL]`)
- **No new privileges** (`security_opt: [no-new-privileges:true]`)
- **Tmpfs** for writable directories (`/tmp`, `/var/cache/nginx`, `/var/run`)

#### Supply Chain
- **Pinned dependencies** in lockfiles (`package-lock.json`, `requirements.txt`)
- **SBOM generation** via Trivy in CI
- **Vulnerability scanning** in CI (Trivy, npm audit, pip-audit)
- **Signed base images** from official registries

### 5. Client-Side Security

#### Content Security Policy
```
default-src 'self';
script-src 'self' 'wasm-unsafe-eval';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
connect-src 'self';
worker-src 'self' blob:;
media-src 'self' blob:;
object-src 'none';
base-uri 'self';
frame-ancestors 'none';
form-action 'self';
manifest-src 'self'
```

#### Security Headers
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=()`
- `Cache-Control: no-store` on API responses

#### Camera Privacy
- **Opt-in per game/exercise** - explicit user action required
- **MediaPipe WASM self-hosted** - no external CDN for models
- **Frames never leave browser** - processed in WebGL/WASM, not uploaded
- **Camera tracks stopped** on pause, tab switch, or game exit

### 6. Audit & Compliance

#### Audit Logging
- **Structured JSON** with request IDs, timing, status
- **Sanitized client errors** - no stack traces or internal details
- **Append-only** runtime audit records
- **Action categories**: auth, consent, profile, gameplay, admin, research

#### Compliance Alignment
| Standard | Status | Notes |
|----------|--------|-------|
| GDPR | Ready | Lawful basis, consent, erasure, portability, DPIA ready |
| HIPAA | Architecture-ready | No PHI stored, BAA-ready, audit controls |
| ISO 27001 | Architecture-ready | Risk assessment, asset management, incident response |
| FDA SaMD | Not applicable | Clear boundaries documented, not a medical device |
| TÜBİTAK | Architecture-ready | Research data management, ethics committee integration |

### 7. Known Limitations

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| Localhost rate limiting | Per-proxy-peer | Configure trusted proxy for public |
| Single-host deployment | No HA | K8s manifests for multi-AZ |
| No external CDN | Higher latency globally | CloudFront/Cloudflare ready |
| No password recovery | Demo only | Operator manual rotation |
| Manual clinician assignment | No self-enrollment | Operator provisioning |
| WebGazer experimental | Low accuracy | Opt-in only, not for clinical use |

## Incident Response

1. **Detect**: Structured logs + health probes
2. **Contain**: `docker compose stop` preserves data
3. **Investigate**: Audit logs + `docker compose logs`
4. **Recover**: `scripts/restore-test.ps1` for PITR
5. **Postmortem**: Document in audit events

## Security Contacts

- **Operator**: Local system administrator
- **Vulnerability reporting**: GitHub Security Advisories
- **No bug bounty** - engineering demonstrator only