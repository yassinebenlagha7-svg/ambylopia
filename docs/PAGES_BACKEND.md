# In-browser backend: API and data reference

Static edition only (`VITE_BACKEND=local`). Code: `frontend/src/local/`.
Tests: `frontend/tests/local.test.ts`.

The UI calls `api(path, method, body)` exactly as it does against FastAPI.
In the static edition the call goes to `handle(method, path, body)`, which:

1. loads the database from `localStorage` (`amblyplay-local-db-v1`),
2. resolves the signed-in user from `amblyplay-local-auth-v1` (12-hour session),
3. runs the route, which validates input and checks role, ownership, consent and plan,
4. saves the database, also after refused requests, so lockout counters persist,
5. returns JSON or throws `ApiError(status, message)`.

Calls are queued, so two tabs' requests in one page never interleave.
Unknown body fields are rejected (`422`), as with Pydantic's `extra="forbid"`.

## Status codes

| Code | Meaning |
|---|---|
| 401 | Not signed in, or wrong credentials |
| 402 | The current plan does not include this feature |
| 403 | Signed in but not allowed (role, consent, family setting) |
| 404 | Not found **or not visible to you**. Other families' records look absent |
| 409 | Conflict: duplicate name, plan limit reached, result already recorded, daily play time used up |
| 422 | Invalid input |
| 429 | Too many attempts (login lockout, AI calls) |

## Routes

Roles: **P** parent, **C** clinician, **K** child (demo), **A** research admin.

| Method and path | Who | Purpose |
|---|---|---|
| `POST /auth/register` | anyone | Parent or clinician account. Username 3–32 `[a-z0-9_-]`, not `demo-*`. Password ≥ 10 characters with a letter and a digit. Adult and terms confirmation required |
| `POST /auth/login` | anyone | PBKDF2 check; 5 failures lock the account for 60 s |
| `POST /auth/demo` `{role}` | anyone | Enter a synthetic demo account (no password exists for them) |
| `GET /auth/me`, `POST /auth/logout` | signed in | Current user with plan and entitlements; sign out |
| `DELETE /auth/account` `{password}` | P, C | Delete the account and everything it owns |
| `GET/POST /profiles`, `PATCH/DELETE /profiles/:id` | P (C reads linked) | Child profiles: nickname, avatar, age band, weaker eye. No real names or birth dates |
| `POST /profiles/:id/consent` | P | Grant (current version + all four statements) or withdraw |
| `GET /profiles/:id/consent-history` | P | Every consent change with time and version |
| `GET/PATCH /profiles/:id/settings` | P; C limited | Contrast, colour channels, daily limit, camera. Clinicians may change display parameters only, within bounds |
| `GET/PUT /profiles/:id/plan` | P, C | Practice plan (5–60 min/day, 1–7 days/week, never above the daily limit) |
| `GET /profiles/:id/analytics` | P, C, K | Stats, adherence, weekly comparison, streaks, level and daily goal |
| `GET /profiles/:id/coach` | P, C (Premium/Clinic) | Algorithmic coach report plus the anonymous input an AI would receive |
| `GET/POST /family/ai-consent` | P | Opt in or out of the optional external AI |
| `POST /profiles/:id/sessions` | P, K | Start a round. Needs consent, an active plan and time left today |
| `POST /sessions/:id/finish` | P, K | Record the result once; adapts fellow-eye contrast by one bounded step |
| `POST /profiles/:id/invites`, `DELETE …/invites/:code` | P | Issue or cancel a single-use clinician code (7 days) |
| `GET /profiles/:id/clinicians`, `DELETE …/clinicians/:cid` | P | See and revoke clinician access |
| `POST /clinic/link` `{code}` | C | Redeem a parent's code |
| `GET /clinic/caseload`, `DELETE /clinic/patients/:id` | C | Linked patients with adherence and trends; unlink |
| `GET /clinic/export` | C (Clinic) | CSV-ready caseload export |
| `GET/POST/DELETE /subscription` | P, C | Sandbox subscription: choose, simulate success or decline, cancel |
| `POST /starter-kit/orders` | P | Sandbox Starter Kit order ($5 single, $10 family) |
| `GET /plans` | anyone | Plan catalogue |
| `GET /export` | P, C | All of the account's data as JSON |
| `POST /surveys` | P, C | SUS, satisfaction or clinician questionnaire (stored without the user id) |
| `POST /perf` | anyone | Page-load timing sample |
| `GET /evaluation`, `GET /admin/overview` | A | Aggregated evaluation metrics; counts |

## Stored data (`Database`, `frontend/src/local/store.ts`)

| Collection | Contents | Notes |
|---|---|---|
| `users` | id, username, role, PBKDF2 hash and salt, demo flag, lockout counters | No e-mail, no real name |
| `profiles` | id, owner, nickname, avatar, age band, weaker eye | Pseudonymous by design |
| `consents` | profile, granted, version, actor, time | Append-only history |
| `settings` | per profile: contrast, channels, daily limit, camera | Defaults follow the weaker eye |
| `plans` | per profile: minutes/day, days/week, set by | |
| `sessions` | game, level, hits, attempts, duration, status, reaction time, contrast, heat-map, camera aggregates | At most 500 per profile; rows older than 365 days are deleted on load |
| `contrast` | contrast changes with the reason shown to adults | |
| `subscriptions`, `invoices` | plan and sandbox invoice numbers (`SBX-…`) | No card data exists |
| `invites`, `links` | clinician codes and active clinician–profile links | |
| `ai_opt_in` | family opt-in to the external AI | The API key is kept in `sessionStorage` only |
| `surveys` | questionnaire kind, answers, score, demo flag | No user id |
| `perf` | page-load samples | |
| `audit` | security-relevant events (sign-in, consent, link, deletion) | |

## Personalisation

`frontend/src/local/coach.ts` builds the coach report in two ways:

- **Algorithmic (default, free):** rules over the child's own recorded rounds
  give a pace suggestion, a performance summary, engagement and progress
  statements, and encouragement matched to the age band. Every statement
  cites the numbers it comes from.
- **AI (optional):** only when the family has opted in and an adult pastes
  their own OpenAI key. The model receives anonymous aggregates (no nickname,
  no ids). Its reply must match a JSON schema, may not contain clinical
  wording (diagnosis, cure, treatment, vision improvement and similar), and
  may suggest a pace at most one level from the rule-based one. Anything else,
  any error and any rate limit (10 calls/hour) falls back to the algorithmic
  report with a visible note. The source badge always says which one is shown.

Neither path changes settings by itself; contrast adapts only through the
bounded rule in `adaptive.ts`, the same rule as `backend/app/services/adaptive.py`.
