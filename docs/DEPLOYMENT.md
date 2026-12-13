# Deployment

AmblyPlay has two deployable editions that share one frontend codebase:

| Edition | What runs where | Data | Guide |
|---|---|---|---|
| **Server edition** (this guide) | FastAPI + PostgreSQL + Redis + nginx on one Azure VM, reached through a Cloudflare Tunnel at the custom domain | Server-side, with row-level security | this file |
| Static edition | The same React app on GitHub Pages with an in-browser backend (`VITE_BACKEND=local`) | In the visitor's browser only | [PAGES_DEPLOYMENT.md](PAGES_DEPLOYMENT.md) |

The server edition is the one that matches the proposal's client–server architecture
(accounts that work across devices, clinician access, server-side audit and backups).

## Architecture of the deployment

```
 visitor ──HTTPS──▶ Cloudflare edge (TLS, DDoS protection, cache for /assets)
                         │  outbound-only tunnel (QUIC/HTTP2), no inbound ports
                         ▼
   Azure VM (Ubuntu 24.04, 1 vCPU / 1 GiB + 2 GiB swap, EU region)
   └─ Docker Compose project "amblyplay"
        cloudflared ──▶ web (nginx: SPA, security headers, /api proxy)
                              └─▶ api (FastAPI, 1 worker) ──▶ db (PostgreSQL 17, volume pgdata)
                                                          └─▶ redis (rate limits, no persistence)
   systemd timers: nightly encrypted backup · 10-min pull-based update · 2-min health watchdog
```

- **No open ports.** The VM's network security group allows no inbound traffic, and Compose
  publishes no host ports. The only way in is the tunnel, which `cloudflared` opens
  *outwards*. Administration goes through `az vm run-command` (Azure's agent), so there is
  no SSH port either.
- **TLS** terminates at Cloudflare with a free, automatically renewed certificate. nginx
  redirects any plain-HTTP request to HTTPS and sends HSTS on HTTPS responses.
- **Images** are built by GitHub Actions (`release.yml`), but only after the full
  `Verify AmblyPlay` workflow passes on `main`. They are published to GitHub Container
  Registry (free for public repositories). The VM pulls them; GitHub holds no cloud
  credentials.

## Accounts needed (all free)

| Service | Used for | Cost |
|---|---|---|
| GitHub Student Developer Pack → Name.com | Custom domain, first year | Free for 1 year; renewal is not free (see [COSTS.md](COSTS.md)) |
| Cloudflare (Free plan) | DNS, TLS certificate, tunnel, DDoS protection | Free |
| Azure for Students | Virtual machine, disk | Covered by the US$100 student credit, no card required |
| GitHub | Code, CI/CD, container registry, uptime checks | Free for public repositories |

## First deployment

Run these from a machine with the Azure CLI and `cloudflared`. Replace `amblyplay.app` if you use another domain.

1. **Domain and DNS.** Register the domain, add it to Cloudflare, and point the registrar's
   nameservers to the two Cloudflare nameservers. Wait until Cloudflare shows the zone as
   *Active*.
2. **Tunnel.**
   ```bash
   cloudflared tunnel login                        # browser: authorise the zone
   cloudflared tunnel create amblyplay
   cloudflared tunnel route dns amblyplay amblyplay.app
   cloudflared tunnel route dns amblyplay www.amblyplay.app
   cloudflared tunnel token amblyplay              # copy the token, never commit it
   ```
3. **Virtual machine** (free-tier size, EU region, no public inbound ports):
   ```bash
   az group create -n amblyplay-rg -l <eu-region>
   az vm create -g amblyplay-rg -n amblyplay-vm --image Ubuntu2404 --size Standard_B2ats_v2 \
     --admin-username amblyadmin --generate-ssh-keys --public-ip-sku Standard \
     --nsg-rule NONE --os-disk-size-gb 64 --storage-sku Premium_LRS
   ```
   The VM needs outbound internet access (packages, images, tunnel). Its NSG has no
   inbound allow rules.
4. **Bootstrap** (installs Docker, swap, unattended upgrades and the timers, generates the
   secrets on the VM, starts the stack):
   ```bash
   az vm run-command invoke -g amblyplay-rg -n amblyplay-vm --command-id RunShellScript \
     --scripts "curl -fsSL https://raw.githubusercontent.com/yassinebenlagha7-svg/ambylopia/main/deploy/server/bootstrap.sh -o /root/bootstrap.sh && PUBLIC_ORIGIN=https://amblyplay.app TUNNEL_TOKEN='<token>' bash /root/bootstrap.sh"
   ```
   The token is passed once and stored only in `/opt/amblyplay/.env` (mode 600).
5. **Monitoring.** In the GitHub repository, set the variable `PUBLIC_URL` to
   `https://amblyplay.app` (Settings → Secrets and variables → Actions → Variables). The
   `Uptime check (server)` workflow then probes the site every 15 minutes.

## Day-to-day operation

| Task | How |
|---|---|
| Deploy a change | Merge to `main`. CI passes → `release.yml` publishes images → the VM pulls them within 10 minutes (`amblyplay-update.timer`). Migrations run automatically (`migrate` service). |
| Roll back | Set `IMAGE_TAG=sha-<commit>` in `/opt/amblyplay/.env` and run `deploy/server/update.sh`. |
| See status | `az vm run-command invoke ... --scripts "cd /opt/amblyplay && docker compose -f compose.yaml -f compose.prod.yaml ps"` |
| Logs | `docker compose ... logs --since 1h api` (JSON lines; no IP addresses in access logs, rotated at 3 × 10 MB per container) |
| Demo password for evaluators | `grep DEMO_PASSWORD /opt/amblyplay/.env`. Share it privately, never in the repository. |

## Backups and recovery

- `amblyplay-backup.timer` runs `deploy/server/backup.sh` every night at 02:30 UTC. It
  runs `pg_dump` in custom format, encrypts it with AES-256 (OpenSSL, PBKDF2 200 000
  iterations) using `/etc/amblyplay/backup.key`, keeps 7 days and refuses suspiciously
  small dumps.
- **Off-host copy (recommended):** create an Azure Storage container with a 7-day lifecycle
  delete rule and put a write-only SAS URL in `/etc/amblyplay/backup-sas-url`; each backup
  is then also uploaded there.
- **Keep a copy of `backup.key` somewhere other than the VM** (for example a password
  manager). Without it, backups cannot be decrypted.
- **Restore drill:** `deploy/server/restore-check.sh` decrypts the newest backup into a
  *new scratch database*, prints the migration version and row counts, and drops the
  scratch database. The live database is never touched.
- **Full restore** (after data loss): stop `api`, drop and recreate the `amblyplay`
  database, then pipe the decrypted dump into `pg_restore -d amblyplay`, and start the stack
  again.

## Persistence

The PostgreSQL data lives in the named Docker volume `amblyplay_pgdata` on the VM's
managed disk. It survives container restarts, image updates and VM reboots. Never run
`docker compose down -v` on the server.

## Local production simulation

To try the production topology on a laptop without the tunnel:

```bash
docker compose -f compose.yaml -f compose.prod.yaml --env-file prodsim.env build
docker compose -f compose.yaml -f compose.prod.yaml --env-file prodsim.env up -d db redis migrate api web
```

Use a separate `COMPOSE_PROJECT_NAME` in `prodsim.env` so the development volume is not
touched.
