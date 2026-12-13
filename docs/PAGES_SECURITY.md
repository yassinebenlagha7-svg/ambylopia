# Security and privacy audit: GitHub Pages edition

Scope: the static build (`VITE_BACKEND=local`) served from GitHub Pages.
For the Docker edition (RLS, Argon2id, Redis rate limits, headers) see
`OPERATIONS.md` and `ENGINEERING_REPORT.md`.

## Threat model

The static site has no server and no shared database. Each browser holds
only the accounts created in it. The main risks are therefore:

1. one person on a **shared device** seeing another family's data,
2. data leaving the device without the family knowing,
3. a child reaching adult functions,
4. the app making medical claims it cannot support,
5. script injection through stored or displayed text.

A person editing their own browser storage can change their own data. That is
accepted: it affects nobody else, and the evaluation excludes demo data and
reports where its data came from.

## Controls and verification

| # | Control | Where | Verified by |
|---|---|---|---|
| 1 | Passwords hashed with PBKDF2-SHA-256, 310,000 iterations, random salt; constant-time comparison; plain password never stored | `local/store.ts` | Unit: "registers with a password policy" checks storage contains no password |
| 2 | Password policy (≥ 10, letter + digit); `demo-*` names reserved | `server.ts` `/auth/register` | Unit |
| 3 | Lockout: 5 failures → 60 s | `/auth/login` | Unit |
| 4 | Sessions expire after 12 h; sign-out clears them | `server.ts` | Code review |
| 5 | Demo accounts have no usable password; entry only via the demo buttons | `local/seed.ts` | Unit: empty password refused |
| 6 | Every read and write checks ownership; other families' records return 404, not 403 | `profileFor`, `visibleProfiles` | Unit: isolation between families and unlinked clinicians |
| 7 | Clinician access only through a parent's single-use, expiring code; parent can revoke | invites, `/clinic/link` | Unit |
| 8 | Clinicians cannot change family decisions (daily limit, camera) or start play; parameters bounded | settings, plan, sessions routes | Unit |
| 9 | Consent required before play, versioned, with four explicit statements; withdrawal stops recording | consent and session routes | Unit |
| 10 | Camera features off by default; only aggregates are stored, never images | settings, finish route | Unit: aggregates refused when camera is off |
| 11 | Strict input validation, unknown fields rejected, lengths and ranges checked | `server.ts` helpers | Unit |
| 12 | React escapes all output; no `dangerouslySetInnerHTML` | `src/` | `grep` finds none |
| 13 | Content-Security-Policy meta tag: scripts from self only; `connect-src` self and `api.openai.com`; no inline script | `vite.config.ts` | Built `index.html` inspected |
| 14 | External AI only with family opt-in and the adult's own key; key in `sessionStorage` (cleared when the tab closes); anonymous aggregates only | `local/coach.ts` | Unit: no nickname in AI input |
| 15 | AI output filtered for clinical claims and bounded | `parseAiReply` | Unit |
| 16 | No analytics, trackers, fonts or CDNs from third parties | `index.html`, CSP | CSP |
| 17 | Data minimisation: nickname and age band only, no e-mail, no birth date | data model | `PAGES_BACKEND.md` |
| 18 | Retention: 365 days and 500 rounds per child; export and full deletion; "erase this device" | `store.ts`, Privacy centre | Unit: export and deletion |
| 19 | Surveys stored without the user id | `/surveys` | Unit |
| 20 | Sandbox payments: no card fields, no provider contacted | `pages/Plans.tsx` | Browser |
| 21 | Prototype status shown on every page and in the consent | banner, consent | Browser |

## GDPR / KVKK mapping

| Principle | How |
|---|---|
| Lawful basis, consent for a child's data | Parent's versioned consent with the four statements; consent history kept |
| Transparency | Privacy notice (`components/DataNotice.tsx`) before registration and in the consent dialog |
| Minimisation | Pseudonymous profiles; no contact details |
| Storage limitation | Automatic 365-day retention |
| Access and portability | JSON export |
| Erasure | Account deletion with password; device erase |
| Security | Controls 1–16 |
| No transfer abroad by default | Nothing leaves the browser unless the family opts into the AI with its own key |

## Known limitations

- Enforcement runs in the browser, so it protects people from each other on a
  shared device but not a user from themself.
- HTTP headers (`frame-ancestors`, HSTS settings, `Permissions-Policy`) cannot
  be set on GitHub Pages. Clickjacking risk is low because the site has no
  cross-origin state to abuse, but it is not prevented by a header.
- `localStorage` is readable by any script on the same origin. The CSP limits
  scripts to the site's own files.
- No password recovery.
- `npm audit` should be checked in CI; the Pages workflow runs tests and lint,
  and the existing `verify.yml` runs dependency audits.
