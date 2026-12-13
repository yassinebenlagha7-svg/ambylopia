# Operations

## Local Deployment

### Prerequisites
- Docker Desktop with Linux containers
- PowerShell (Windows) or Bash (Linux/macOS)
- 8GB+ RAM recommended
- Internet access for initial image pulls and MediaPipe model downloads

### Quick Start
```powershell
cd C:\Users\yecin\amblyplay-2.0
.\scripts\setup.ps1          # Generates .env with random secrets (run once)
docker compose up --build -d # Starts all 6 services
```

### Services Started
| Service | Port | Description |
|---------|------|-------------|
| Web (Nginx + React) | 8080 | Frontend application |
| API (FastAPI) | 8000 | Backend API (internal) |
| PostgreSQL | 55439 | Primary database |
| Redis | 56379 | Rate limiting + cache |
| MinIO | 9000/9001 | S3-compatible storage + console |

### Access
- **Application**: http://localhost:8080
- **API Docs**: http://localhost:8080/api/docs (Swagger UI; CSP may block external assets)
- **OpenAPI Spec**: http://localhost:8080/api/openapi.json (machine-readable)
- **MinIO Console**: http://localhost:9001 (credentials in .env)

### Demo Accounts
All accounts use the `DEMO_PASSWORD` from your local `.env` file:
- `demo-parent` — Family dashboard, profile management, consent, subscription
- `demo-child` — Play space (requires parent consent enabled)
- `demo-clinician` — Read-only assigned family analytics, assessments
- `demo-admin` — Operational audit overview, feature flags, system health
- `demo-other-parent` — Isolated second family

### First Run Steps
1. Sign in as `demo-parent`
2. Navigate to **Family profiles**
3. Click **Enable demo consent** for a profile
4. Navigate to **Game library** and play any game
5. Complete a round, click **Save results**
6. View analytics on **Overview**

### Stopping (Preserves Data)
```powershell
docker compose stop
```

### Stopping (Destroys Data)
```powershell
docker compose down -v  # ⚠️ Removes PostgreSQL and MinIO volumes
```

## Backup and Recovery

### Automated Backup
```powershell
.\scripts\backup.ps1  # Creates timestamped .dump in backups/ + MinIO tarball
```

**Outputs:**
- `backups/amblyplay-YYYYMMDD-HHMMSS.dump` (PostgreSQL pg_dump custom format)
- `backups/amblyplay-minio-YYYYMMDD-HHMMSS.tar.gz` (MinIO exports bucket)

**Protect the `backups/` folder like application data.** Store encrypted copies off-host for production use.

### Test Restore
```powershell
.\scripts\restore-test.ps1 -BackupPath backups\amblyplay-<timestamp>.dump
```
Creates isolated recovery database `amblyplay_recovery_<timestamp>` without replacing active data. Inspect counts, migration version, and access policies before any approved cutover.

### Recovery Procedure
1. Run test restore to verify backup integrity
2. Measure actual recovery time (RTO target: <30 min for local)
3. For production cutover: coordinate maintenance window, switch DNS, verify
4. Keep associated role/bootstrap configuration and environment secrets separately (pg_dump is not a cluster-role backup)

### Suggested Retention
- Keep last 7 daily local backups
- Review erasure requests before reuse
- Periodically test restore (monthly minimum)
- Cleanup remains explicit operator action, not automatic

## Public Deployment Preparation (Not Provisioned)

This repository does **not** provision cloud resources, purchase domains, or make availability claims. For production deployment:

### Infrastructure Requirements
- **Kubernetes cluster** (EKS/GKE/AKS or self-managed) - see `k8s/overlays/production`
- **Managed PostgreSQL** (Cloud SQL, RDS, or Patroni cluster) - external to cluster
- **Managed Redis** (Memorystore, ElastiCache, or Redis Cluster)
- **S3-compatible storage** (MinIO, Cloudflare R2, AWS S3)
- **TLS certificates** (cert-manager + Let's Encrypt or custom)
- **Ingress controller** (nginx-ingress or cloud load balancer)
- **WAF/DDoS protection** (Cloudflare, AWS Shield, etc.)

### Configuration Checklist
- [ ] Supply secrets via secret store (SealedSecrets, External Secrets, Vault)
- [ ] Set `ALLOWED_ORIGIN` to exact HTTPS origin
- [ ] Set `SECURE_COOKIES=true`
- [ ] Remove PostgreSQL/Redis host ports from compose (use internal DNS)
- [ ] Configure trusted-proxy client-IP strategy for rate limiting
- [ ] Set resource limits (CPU/memory) for all containers
- [ ] Configure Docker log rotation (`max-size: 10m, max-file: 5`)
- [ ] Set up host monitoring (Prometheus + Grafana)
- [ ] Configure certificate renewal (cert-manager)
- [ ] Schedule automated backups (CronJob + backup script)
- [ ] Define alert destinations (PagerDuty, Slack, email)
- [ ] Never expose seeded demo credentials on public service

### High Availability (Not in Compose)
Single Compose host is **not highly available**. Production HA requires:
- Multiple API replicas behind health-aware ingress
- Managed or replicated PostgreSQL (Patroni, Cloud SQL HA)
- Redis Cluster or Sentinel
- Multi-AZ deployment
- Off-host backups with cross-region replication
- Failure drills and documented runbooks
- Budget/operational approval

## Privacy and Security Operations

### Data Handling
- **No patient data, emails, DOBs, camera recordings, or biometric landmarks** in demonstrator
- **Keep request body logging off** (only structured audit events)
- **Audit events** contain action names and synthetic identifiers only
- **Separate migration owner credentials** from API credentials

### Secret Rotation
Rotate by explicitly changing database roles and reseeding synthetic accounts under operator control:
1. Generate new passwords via `setup.ps1` or manual SQL
2. Update `.env` and restart services
3. Invalidate existing sessions (truncates `auth_sessions`)
4. Editing `.env` alone does **not** rotate existing database passwords

### Clinician Assignment
- Multiple clinician-family assignments supported in data model
- Assignment provisioning is an **operator task** (manual SQL or admin UI)
- No clinician self-enrollment, real parental identity verification, password reset email, or billing integration implemented

## Monitoring and Observability

### Health Endpoints
- `GET /api/health` — Process health (`{"status":"ok","mode":"synthetic-demonstrator"}`)
- `GET /api/ready` — PostgreSQL + Redis + MinIO connectivity

### Logs
```powershell
docker compose logs --tail 100 api    # Request IDs, timings, status
docker compose logs --tail 100 web    # Nginx access/error logs
docker compose logs --tail 100 db     # PostgreSQL logs
```

### Metrics (Production)
- Prometheus scrape `/api/metrics` (not implemented in demo)
- Key metrics: request latency, error rate, active sessions, DB connections, Redis memory
- Grafana dashboards for: API health, game session volume, CV usage, subscription status

## Maintenance

### Routine Tasks
| Task | Frequency | Command |
|------|-----------|---------|
| Backup | Daily | `.\scripts\backup.ps1` |
| Test Restore | Monthly | `.\scripts\restore-test.ps1` |
| Log Rotation | Automatic | Docker `--log-opt max-size=10m --log-opt max-file=5` |
| Dependency Update | Monthly | `npm update` / `pip install -U` + test |
| Security Scan | Weekly | CI pipeline + `trivy fs .` |
| Certificate Renewal | Auto (90 days) | cert-manager |

### Database Maintenance
```powershell
# Vacuum/analyze (run during low usage)
docker compose exec db psql -U amblyowner -d amblyplay -c "VACUUM ANALYZE;"

# Check migration status
docker compose exec api alembic current

# Check RLS policies
docker compose exec db psql -U amblyowner -d amblyplay -c "SELECT * FROM pg_policies WHERE schemaname='public';"
```

### Scaling (Production)
```bash
# Scale API replicas
kubectl scale deployment amblyplay-api --replicas=5 -n amblyplay

# Scale web replicas
kubectl scale deployment amblyplay-web --replicas=5 -n amblyplay
```

## Troubleshooting

### Common Issues

| Symptom | Cause | Resolution |
|---------|-------|------------|
| `docker compose up` fails | Port conflict | Change ports in compose.yaml (55439, 56379, 8080, 9000) |
| API `503 Service Unavailable` | Redis down | Check `docker compose logs redis` |
| `403 Origin not allowed` | Origin mismatch | Set `ALLOWED_ORIGIN` to exact frontend URL |
| Camera not working | HTTPS required | Use `localhost` (secure context) or configure HTTPS |
| `pg_dump` corrupt | PowerShell redirection | Use `docker compose cp` method (see backup.ps1) |
| Migration fails | Schema drift | Restore from backup, never force downgrade |

### Debug Commands
```powershell
# API shell
docker compose exec api python -c "from app.db import engine; print(engine.url)"

# Database shell
docker compose exec db psql -U amblyowner -d amblyplay

# Redis shell
docker compose exec redis redis-cli

# MinIO shell
docker compose exec minio mc alias set local http://localhost:9000 amblyplay $MINIO_PASSWORD
docker compose exec minio mc ls local/amblyplay-exports
```

## Version Compatibility

| Component | Version | Upgrade Policy |
|-----------|---------|----------------|
| PostgreSQL | 17 | Major: test thoroughly, backup first |
| Redis | 7 | Minor: safe, Major: check breaking changes |
| Node | 20 LTS | Even LTS only |
| Python | 3.12 | Minor: safe, Major: test CI |
| Phaser | 3.90 | Pin until Phaser 4 migration |
| MediaPipe | Latest | Test CV accuracy after upgrade |

---

*Operations guide for AmblyPlay 2.0*  
*Engineering demonstrator — Not a medical treatment*